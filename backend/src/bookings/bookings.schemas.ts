import { z } from "zod";
import { zId, zPage, zText } from "../common/values.js";
import { couponCodes } from "./court-coupons.service.js";

export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày có dạng YYYY-MM-DD.");
const zMinute = z.number().int().min(0).max(1440);

/** Một khung giờ ở một sân chơi (Sân 1 … Sân N) */
export const slotBody = z
  .object({
    unitId: zId,
    date: zDate,
    startMinute: zMinute.refine((minute) => minute < 1440, "Giờ bắt đầu không hợp lệ."),
    /** Quá 1440 là khung giờ qua đêm (sang ngày hôm sau), tối đa 2880 */
    endMinute: z.number().int().min(1).max(2880),
  })
  .refine((slot) => slot.startMinute < slot.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  });

export const availabilityQuery = z.object({ date: zDate });

const zClock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải dạng HH:mm.");
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** Tìm sân còn trống: ngày và khoảng giờ (`timeFrom` < `timeTo`, cùng một ngày) */
export const availableCourtsQuery = z
  .object({ date: zDate, timeFrom: zClock, timeTo: zClock })
  .refine((value) => minutesOf(value.timeFrom) < minutesOf(value.timeTo), {
    message: "Giờ bắt đầu phải trước giờ kết thúc.",
    path: ["timeTo"],
  })
  .transform((value) => ({
    ...value,
    fromMinute: minutesOf(value.timeFrom),
    toMinute: minutesOf(value.timeTo),
  }));

/** Lưới ngày × khung giờ của một sân chơi: bắt đầu từ `from` (mặc định hôm nay), `days` ngày (mặc định 14) */
export const calendarQuery = z.object({
  from: zDate.optional(),
  days: z.coerce.number().int().min(1).max(31).default(14),
});

export const holdBody = slotBody;

const buyer = {
  name: z.string().trim().min(2, "Nhập họ tên.").max(255),
  phone: z
    .string()
    .trim()
    .regex(/^(0|\+?84)\d{9}$/, "Số điện thoại không hợp lệ."),
  email: z.string().trim().email("Email không hợp lệ.").max(255).nullable().optional(),
};

/** Dịch vụ của sân khách chọn lúc đặt ("Thêm dịch vụ" ở trang xác nhận đặt lịch): mã dịch vụ và số lượng */
export const serviceLines = z
  .array(z.object({ serviceId: zId, quantity: z.number().int().min(1).max(100).default(1) }))
  .max(20, "Tối đa 20 dịch vụ.")
  .default([]);

/**
 * Khách vãng lai đặt sân không cần đăng nhập: họ tên và số điện thoại bắt buộc (số điện thoại cũng là "mật khẩu" để tra
 * cứu đơn về sau), `deviceToken` là token thiết bị để gửi thông báo ở bước thông báo đa kênh.
 */
export const guestCreateBody = z.object({
  courtId: zId,
  slots: z.array(slotBody).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
  buyer: z.object(buyer),
  note: zText(1000).optional(),
  /** Mã giảm giá (có thể nhiều mã) */
  couponCodes,
  deviceToken: z.string().trim().min(1).max(255).optional(),
  /** Thuê huấn luyện viên của chi nhánh cho các khung giờ đã chọn */
  coachId: zId.optional(),
  services: serviceLines,
  /** Dùng gói nhiều buổi của số điện thoại này: các khung giờ sớm nhất do gói chi trả */
  customerPackageId: zId.optional(),
});

const guestPhone = z.string().trim().min(9, "Nhập số điện thoại của đơn.").max(20);

/** Tra cứu đơn của khách vãng lai: mã đơn (trên đường dẫn) kèm số điện thoại đã đặt */
export const guestLookupQuery = z.object({ phone: guestPhone });

export const guestUpdateBody = z.object({
  phone: guestPhone,
  name: z.string().trim().min(2, "Nhập họ tên.").max(255).optional(),
  email: z.string().trim().email("Email không hợp lệ.").max(255).nullable().optional(),
  note: zText(1000).optional(),
  deviceToken: z.string().trim().min(1).max(255).optional(),
});

export type GuestCreateInput = z.infer<typeof guestCreateBody>;
export type GuestUpdateInput = z.infer<typeof guestUpdateBody>;

/**
 * Khoản phát sinh của đơn: `service` chọn từ dịch vụ của sân (giá lấy từ bảng dịch vụ, có thể ghi đè giá của sân),
 * `surcharge` phụ thu và `discount` giảm giá nhập tay (số tiền dương, hệ thống tự đặt dấu).
 */
export const extraBody = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("service"),
    serviceId: zId,
    quantity: z.number().int().min(1).max(100).default(1),
    note: zText(255).optional(),
  }),
  z.object({
    kind: z.enum(["surcharge", "discount"]),
    label: z.string().trim().min(2, "Nhập nội dung khoản này.").max(255),
    amount: z.number().int().min(1).max(1e10),
    note: zText(255).optional(),
  }),
]);

/** Thêm khung giờ vào đơn đã đặt (cùng cơ sở); giá theo bảng giá, đơn chưa thu đủ thì còn phải thu thêm */
export const addSlotsBody = z.object({
  slots: z.array(slotBody).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
});

/** Khách tự đặt thêm vào đơn đã thanh toán: dịch vụ của sân và khung giờ mới */
export const selfExtraBody = z
  .object({
    services: z
      .array(z.object({ serviceId: zId, quantity: z.number().int().min(1).max(100).default(1) }))
      .max(20)
      .default([]),
    slots: z.array(slotBody).max(20, "Tối đa 20 khung giờ.").default([]),
  })
  .refine((value) => value.services.length + value.slots.length > 0, {
    message: "Chọn dịch vụ hoặc khung giờ muốn đặt thêm.",
  });

/** Như `selfExtraBody` cho khách vãng lai, kèm số điện thoại của đơn */
export const guestSelfExtraBody = z.object({ phone: guestPhone, extra: selfExtraBody });

export const guestPhoneBody = z.object({ phone: guestPhone });

export type SelfExtraInput = z.infer<typeof selfExtraBody>;
export type ExtraInput = z.infer<typeof extraBody>;
export type AddSlotsInput = z.infer<typeof addSlotsBody>;

/** Khách đặt sân trên website */
export const createBookingBody = z.object({
  courtId: zId,
  slots: z.array(slotBody).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
  note: zText(1000).optional(),
  /** Mã giảm giá (có thể nhiều mã) */
  couponCodes,
  /** Dùng gói nhiều buổi của khách: các khung giờ sớm nhất do gói chi trả */
  customerPackageId: zId.optional(),
  /** Thuê huấn luyện viên của chi nhánh cho các khung giờ đã chọn */
  coachId: zId.optional(),
  services: serviceLines,
  /** Bỏ trống thì lấy từ hồ sơ khách */
  buyer: z.object(buyer).partial().optional(),
});

/** Báo giá cả đơn trước khi đặt: các khung giờ đã chọn và mã giảm giá */
export const quoteOrderBody = z.object({
  courtId: zId,
  slots: z.array(slotBody).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
  couponCodes,
  customerPackageId: zId.optional(),
  /** Thuê huấn luyện viên của chi nhánh cho các khung giờ đã chọn */
  coachId: zId.optional(),
  services: serviceLines,
  /** Số điện thoại người đặt (khách vãng lai): có thì báo giá tính cả giảm giá khách quen */
  phone: z.string().trim().max(20).optional(),
});

/** Admin tạo đơn tại quầy: nhập thông tin người đặt, có thể đã thu tiền */
/**
 * Phần tính giá của đơn tạo tại quầy, dùng chung cho xem trước giá và tạo đơn: khung giờ, dịch vụ của sân, phụ thu /
 * giảm giá và tổng tiền sửa tay (chênh lệch so với tổng tính được ghi thành một khoản điều chỉnh).
 */
export const adminPricingBody = z.object({
  courtId: zId,
  /** Dùng gói nhiều buổi của khách: các khung giờ đầu tiên do gói chi trả (giá 0), mỗi khung trừ một buổi */
  customerPackageId: zId.optional(),
  /** Thuê huấn luyện viên của chi nhánh cho các khung giờ đã chọn */
  coachId: zId.optional(),
  slots: z.array(slotBody).min(1, "Chọn ít nhất một khung giờ.").max(50),
  services: z
    .array(
      z.object({
        serviceId: zId,
        quantity: z.number().int().min(1).max(100).default(1),
      }),
    )
    .max(20)
    .default([]),
  adjustments: z
    .array(
      z.object({
        kind: z.enum(["surcharge", "discount"]),
        label: z.string().trim().min(2, "Nhập nội dung khoản này.").max(255),
        amount: z.number().int().min(1).max(1e10),
      }),
    )
    .max(20)
    .default([]),
  totalOverride: z.number().int().min(0).max(1e10).optional(),
});

/**
 * Admin tạo đơn tại quầy: nhập thông tin người đặt. Như bản cũ, `status` mặc định pending (chờ thanh toán); chọn
 * confirmed (đã thanh toán) để xác nhận ngay. `depositAmount` không bắt buộc; đã thu đủ cọc (hoặc đã thu tiền khi không
 * có cọc) thì đơn tự xác nhận.
 */
export const adminCreateBookingBody = adminPricingBody.extend({
  buyer: z.object(buyer),
  note: zText(1000).optional(),
  adminNote: zText(1000).optional(),
  teamName: zText(255).optional(),
  description: zText(2000).optional(),
  status: z.enum(["confirmed", "pending"]).default("pending"),
  depositAmount: z.number().int().min(0).max(1e10).default(0),
  /** Số tiền đã thu ngay */
  paidAmount: z.number().int().min(0).max(1e10).default(0),
  paymentMethod: z.enum(["cash", "bank_transfer"]).default("cash"),
  /** Đặt bằng hạn mức giờ của tài khoản doanh nghiệp: đơn xác nhận ngay, công ty trả theo kỳ */
  corporateAccountId: zId.optional(),
  /** Hoa hồng cho người giới thiệu, phần trăm của tổng tiền */
});

export type AdminPricingInput = z.infer<typeof adminPricingBody>;

export const cancelBody = z.object({ reason: zText(255).optional() });

/** Admin huỷ trực tiếp: `refundAmount` bỏ trống = tiền hoàn theo chính sách của chi nhánh */
export const adminCancelBody = cancelBody.extend({
  refundAmount: z.number().int().min(0).max(1e10).optional(),
});

/** Duyệt hoặc từ chối yêu cầu huỷ, kèm ghi chú gửi khách (tuỳ chọn) */
export const reviewBody = z.object({ note: zText(500).optional() });

/** Từ chối yêu cầu huỷ bắt buộc có lý do gửi khách (như 365sport) */
export const rejectReviewBody = z.object({
  note: z
    .string()
    .trim()
    .min(1, "Nhập lý do từ chối để gửi cho khách.")
    .max(500, "Tối đa 500 ký tự."),
});

export const refundListQuery = zPage.extend({
  status: z.enum(["pending", "done", "all"]).default("pending"),
  q: z.string().trim().max(100).optional(),
});

/** Xác nhận đã hoàn tiền cho khách */
export const completeRefundBody = z.object({
  method: z.enum(["cash", "bank_transfer"]),
  note: zText(255).optional(),
});

export const adminUpdateBody = z
  .object({
    status: z.enum(["confirmed", "no_show"]),
    adminNote: zText(1000),
    /** Thông tin người đặt, đội, mô tả và ghi chú của khách (sửa như form sửa đơn của 365sport) */
    buyerName: z.string().trim().min(2, "Nhập họ tên người đặt.").max(255),
    buyerPhone: z.string().trim().min(9, "Số điện thoại chưa đúng.").max(20),
    buyerEmail: z.string().trim().email("Email không hợp lệ.").max(255).nullable(),
    teamName: zText(255),
    description: zText(2000),
    note: zText(1000),
  })
  .partial();

/** Nhận sân: `code` (mã nhận sân của khách, tuỳ chọn) và `force` (nhân viên bỏ qua khung giờ để sửa sai sót) */
export const checkInBody = z.object({
  code: z.string().trim().max(40).optional(),
  force: z.boolean().default(false),
});

/** Nội dung mã QR của khách: `SPORT365:<mã đơn>:<mã>` */
export const checkInScanBody = z.object({ payload: z.string().trim().min(1).max(100) });

export const adminCollectBody = z.object({
  amount: z.number().int().positive().max(1e10),
  method: z.enum(["cash", "bank_transfer"]).default("cash"),
  note: zText(255).optional(),
});

export const adminListQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]).optional(),
  courtId: zId.optional(),
  date: zDate.optional(),
  /** Khoảng ngày chơi (có khung giờ trong khoảng này); `date` đi kèm thì `date` được dùng */
  from: zDate.optional(),
  to: zDate.optional(),
  /** Chỉ đơn có yêu cầu huỷ đang chờ duyệt */
  cancelRequest: z.literal("pending").optional(),
  /** Phương thức của khoản đã thu (như lọc "Phương thức" ở danh sách đơn của 365sport) */
  method: z.enum(["cash", "bank_transfer", "payos"]).optional(),
  /** Chỉ đơn có dịch vụ hoặc vật tư thuê kèm theo */
  hasServices: z.literal("1").optional(),
  /** Khoảng ngày tạo đơn (giờ Việt Nam) */
  createdFrom: zDate.optional(),
  createdTo: zDate.optional(),
  /** Số khung giờ của đơn: 1, 2 hoặc từ 3 trở lên (`3`) */
  slots: z.enum(["1", "2", "3"]).optional(),
  /** Trạng thái thanh toán: chưa thu, thu một phần, đã thu đủ, có hoàn tiền (chờ xử lý hoặc đã hoàn) */
  payment: z.enum(["unpaid", "partial", "paid", "refund"]).optional(),
});

/** Xuất danh sách: cùng bộ lọc với danh sách, không phân trang */
export const adminExportQuery = adminListQuery.omit({ page: true, limit: true }).extend({
  /** `accounting`: bảng kê kế toán 13 cột, mỗi sân một trang */
  format: z.enum(["csv", "xlsx", "accounting"]).default("csv"),
  /** Chỉ xuất các đơn đã chọn (mã số, cách nhau dấu phẩy, tối đa 200 đơn) */
  ids: z
    .string()
    .regex(/^\d+(,\d+){0,199}$/, "Danh sách đơn đã chọn không hợp lệ.")
    .optional(),
});

/**
 * Đổi giờ: dịch cả đơn sao cho khung giờ sớm nhất bắt đầu ở `date` lúc `startMinute` (như bản cũ, giữ nguyên sân chơi).
 * `dryRun`: chỉ xem trước, không lưu.
 */
export const rescheduleBody = z.object({
  date: zDate,
  startMinute: zMinute.refine((minute) => minute < 1440, "Giờ bắt đầu không hợp lệ."),
  dryRun: z.boolean().default(false),
  /** Chỉ admin: cho phép khung giờ mới đắt hơn (như `allow_price_difference` của 365sport); không đổi tổng tiền của đơn */
  allowPriceDifference: z.boolean().default(false),
});

export type RescheduleInput = z.infer<typeof rescheduleBody>;

/**
 * Đặt định kỳ: lặp theo tuần (cùng thứ với `startDate`) `weeks` buổi cho một sân chơi và khung giờ. `dryRun` chỉ xem
 * ngày nào đặt được; `skipUnavailable` bỏ qua các ngày trùng hoặc bị khoá thay vì từ chối cả chuỗi.
 */
export const seriesCreateBody = z
  .object({
    courtId: zId,
    unitId: zId,
    startDate: zDate,
    weeks: z
      .number()
      .int()
      .min(1, "Đặt định kỳ cần ít nhất 1 tuần.")
      .max(26, "Tối đa 26 tuần một lần."),
    startMinute: zMinute.refine((minute) => minute < 1440, "Giờ bắt đầu không hợp lệ."),
    endMinute: zMinute,
    buyer: z.object(buyer),
    note: zText(1000).optional(),
    skipUnavailable: z.boolean().default(true),
    dryRun: z.boolean().default(false),
    /** Dịch vụ thêm cho mỗi buổi (giá theo bảng dịch vụ của sân) */
    services: serviceLines,
    /** Thu đủ tiền ngay cho mọi buổi (kể cả dịch vụ) bằng phương thức này; không bật thì thu từng đơn sau */
    paidNow: z.boolean().default(false),
    paymentMethod: z.enum(["cash", "bank_transfer"]).default("cash"),
  })
  .refine((series) => series.startMinute < series.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  });

export const seriesListQuery = zPage.extend({
  status: z.enum(["active", "cancelled", "all"]).default("active"),
  q: z.string().trim().max(100).optional(),
});

export const seriesCancelBody = z.object({ reason: zText(255).optional() });

export type SeriesCreateInput = z.infer<typeof seriesCreateBody>;
export type SeriesListQuery = z.infer<typeof seriesListQuery>;

/**
 * Đổi lịch do thời tiết (admin, từng đơn): ngày giờ bắt đầu mới của khung giờ sớm nhất, kèm phí đổi lịch (0 là miễn phí) cộng
 * vào tổng tiền của đơn như một khoản phụ thu phải thu thêm. `dryRun` chỉ xem trước.
 */
export const weatherRescheduleBody = z.object({
  date: zDate,
  startMinute: zMinute.refine((minute) => minute < 1440, "Giờ bắt đầu không hợp lệ."),
  fee: z.number().int().min(0).max(100_000_000).default(0),
  dryRun: z.boolean().default(false),
});

export type WeatherRescheduleInput = z.infer<typeof weatherRescheduleBody>;

/** Lọc danh sách khoá khung giờ đang có (ngày kết thúc từ hôm nay), tuỳ chọn theo cơ sở */
export const blockListQuery = z.object({ courtId: zId.optional() });

/** Khoá một khoảng giờ của một sân chơi (hoặc mọi sân chơi của cơ sở nếu bỏ `unitId`) trong một khoảng ngày */
export const blockBody = z
  .object({
    courtId: zId,
    unitId: zId.nullable().optional(),
    dateFrom: zDate,
    dateTo: zDate,
    startMinute: zMinute.default(0),
    endMinute: zMinute.default(1440),
    reason: zText(255).optional(),
  })
  .refine((block) => block.dateFrom <= block.dateTo, {
    message: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    path: ["dateTo"],
  })
  .refine((block) => block.startMinute < block.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  })
  .refine(
    (block) =>
      (new Date(`${block.dateTo}T00:00:00Z`).getTime() -
        new Date(`${block.dateFrom}T00:00:00Z`).getTime()) /
        86_400_000 <=
      365,
    { message: "Chỉ khoá tối đa 366 ngày một lần.", path: ["dateTo"] },
  );

export type BlockBody = z.infer<typeof blockBody>;
export type BlockListQuery = z.infer<typeof blockListQuery>;
export type SlotInput = z.infer<typeof slotBody>;
export type QuoteOrderInput = z.infer<typeof quoteOrderBody>;
/** Xoá nhiều đơn cùng lúc theo mã đơn nội bộ (như `destroyBatch` của 365sport) */
export const deleteBookingsBody = z.object({
  ids: z.array(zId).min(1, "Chọn ít nhất một đơn.").max(100, "Tối đa 100 đơn một lần."),
});

/** Danh sách giao dịch thanh toán và hoàn tiền (admin) */
export const paymentListQuery = zPage.extend({
  kind: z.enum(["payment", "refund"]).optional(),
  status: z.enum(["pending", "paid", "failed"]).optional(),
  method: z.enum(["cash", "bank_transfer"]).optional(),
});

export type PaymentListQuery = z.infer<typeof paymentListQuery>;
export type CreateBookingInput = z.infer<typeof createBookingBody>;
export type AdminCreateBookingInput = z.infer<typeof adminCreateBookingBody>;
export type AdminListQuery = z.infer<typeof adminListQuery>;
export type AdminExportQuery = z.infer<typeof adminExportQuery>;
