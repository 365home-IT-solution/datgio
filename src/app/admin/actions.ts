"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { VARIANT_BATCH } from "@/features/admin/media";
import { requireAdmin } from "@/features/auth/session";
import { adminApi } from "@/services/backend/admin";
import { BackendError } from "@/services/backend/client";
import { wpTags } from "@/services/wordpress/api";
import type {
  StaffScope,
  BoardGrid,
  BoardOverview,
  BoardPricing,
  BoardQuick,
  BoardStats,
  ChatConversationList,
  ChatMessage,
  ChatThread,
  AdminRole,
  CourtBookingPayosLink,
  LayoutAdmin,
  MembershipTier,
  PackageRedemption,
  NotificationFeed,
  ReferralSettings,
  AppBanner,
  AppPage,
  AppPopup,
  IntegrationGroup,
  EscrowDetail,
  PartnerContract,
  RefundClaim,
  PartnerDocument,
  PartnerHistory,
  PartnerPasswordReset,
  PartnerPayosAdmin,
  PartnerCreated,
  PartnerProfile,
  PartnerUser,
  PartnerSignupApproved,
  SubscriptionPayment,
  PlanMatrix,
  SubscriptionPlan,
  CourtSettlement,
  CourtPackageOrder,
  StaffUser,
  BankAccount,
  CourtCoupon,
  CourtCustomerPackage,
  CourtPackagePlan,
  CourtInvoiceRequest,
  CourtRating,
  CourtPromotion,
  PriceTemplate,
  AdminCustomerDetail,
  Court,
  CourtAmenity,
  CourtBlockCreated,
  CourtBooking,
  CourtBookingService,
  PriceBoard,
  PriceBoardInput,
  PriceBoardPreview,
  CourtPricePreview,
  CourtRescheduleResult,
  CourtSeriesCancelResult,
  CourtSeriesPlan,
  CourtCalendar,
  CourtService,
  SportCategory,
  CustomerHit,
  MediaBulkResult,
  MediaFolder,
  MediaFolderBulkResult,
  MediaImage,
  MediaUsage,
  MediaVariantKey,
  MediaVariantResult,
} from "@/types/admin";

// Đăng nhập / đăng xuất admin đi qua NextAuth (`signIn` / `signOut` ở trình duyệt), không còn ở đây.

/** Xoá toàn bộ cache dữ liệu WordPress ngay lập tức. */
export async function purgeWordPressCache() {
  await requireAdmin();
  updateTag(wpTags.all);
}

/* ------------------------------------------------------------------ */
/* Quản lý phòng: gọi API quản trị của backend (backend kiểm tra đầy đủ) */
/* ------------------------------------------------------------------ */

/** `code` là mã lỗi ổn định của backend (vd `too_early`) để giao diện phản ứng riêng */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string; code?: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";

/* Tag cache của trang công khai (xem `src/services/backend/catalog.ts`, `public-content.ts`): làm mới ngay sau khi
   admin lưu để khách thấy dữ liệu mới, không chờ hết hạn `cacheLife("minutes")` */
const COURT_TAGS = ["courts"] as const;
// Sân, giá, danh mục hiện cả ở trang danh mục và trang khu vực
const CATALOG_TAGS = ["courts", "sport-categories", "areas"] as const;
const PROMOTION_TAGS = ["promotions"] as const;
// Trang app nhúng banner
const BANNER_TAGS = ["site-banners", "app-pages"] as const;
const POPUP_TAGS = ["site-popups"] as const;
const APP_PAGE_TAGS = ["app-pages"] as const;
const AREA_TAGS = ["areas"] as const;

/** Kiểm tra quyền, chạy lời gọi backend, đổi lỗi thành thông báo; thành công thì tải lại dữ liệu trang */
async function run<T>(
  call: (token: string) => Promise<T>,
  tags: readonly string[] = [],
): Promise<ActionResult<T>> {
  const token = await adminToken();
  try {
    const data = await call(token);
    for (const tag of tags) updateTag(tag);
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) {
      return { ok: false, message: error.message, code: error.code };
    }
    throw error;
  }
}

/* Lớp kiểm tra đầu vào ở Next.js: đúng kiểu và giới hạn độ dài; quy tắc nghiệp vụ nằm ở backend */
const text = (max: number) => z.string().max(max).nullable();
const number = z.number().finite().nullable();

const numericId = z.number().int().positive();

/* ---------------- Sân thể thao ---------------- */

const sportCategoryInput = z.object({
  name: z.string().min(1).max(255),
  icon: text(255),
  imageId: z.number().int().positive().nullable().optional(),
  description: text(5000),
  isActive: z.boolean(),
  isOutdoor: z.boolean(),
  sortOrder: z.number().int(),
});
const courtAmenityInput = z.object({
  name: z.string().min(1).max(255),
  icon: text(255),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
});
const courtServiceInput = z.object({
  name: z.string().min(1).max(255),
  description: text(2000),
  price: z.number().finite().min(0).max(1e12),
  unit: text(50),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  warehouseItemId: numericId.nullable(),
});
const unitSlotInput = z.object({
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(2880),
  label: z.string().max(100).nullable().optional(),
  price: z.number().int().min(0).max(1e12),
  blockedDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .max(1000)
    .optional(),
});
const unitSlotsInput = z.array(unitSlotInput).max(48);
const courtInput = z.object({
  name: z.string().min(1).max(255),
  sportCategoryId: z.number().int().positive(),
  partnerId: z.string().uuid().nullable(),
  cancellationTiers: z
    .array(
      z.object({
        hoursBefore: z.number().min(0).max(720),
        refundPercent: z.number().int().min(0).max(100),
      }),
    )
    .max(10)
    .nullable(),
  shortDescription: text(500),
  description: text(20_000),
  provinceCode: z.number().int().positive().nullable(),
  provinceName: text(100),
  wardCode: z.number().int().positive().nullable(),
  wardName: text(100),
  address: text(255),
  wifi: text(100),
  hotline: text(255),
  mapUrl: text(255),
  videoUrl: text(1000),
  videoRatio: z.enum(["16:9", "9:16", "4:3"]).nullable(),
  videoTitle: text(200),
  latitude: number,
  longitude: number,
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  sortOrder: z.number().int(),
  units: z
    .array(
      z.object({
        id: z.number().int().positive().optional(),
        name: z.string().trim().min(1).max(255),
        slots: unitSlotsInput,
        fullBookingDiscount: z
          .string()
          .regex(/^(\d{1,3}(\.\d+)?%|\d{1,10})$/)
          .nullable()
          .optional(),
        bulkDiscountRules: z
          .array(
            z.object({
              slots: z.number().int().min(2).max(100),
              discount: z.number().min(1).max(100),
            }),
          )
          .max(20)
          .optional(),
      }),
    )
    .min(1)
    .max(50),
  amenityIds: z.array(z.number().int().positive()).max(100),
  services: z
    .array(
      z.object({
        serviceId: z.number().int().positive(),
        priceOverride: z.number().finite().min(0).max(1e12).nullable(),
      }),
    )
    .max(100),
  photos: z
    .array(
      z.object({
        id: z.number().int().positive(),
        altText: text(255),
        title: text(255),
        caption: text(1000),
      }),
    )
    .max(50),
});

export async function saveSportCategory(
  id: number | null,
  input: unknown,
): Promise<ActionResult<SportCategory>> {
  await requireAdmin();
  const body = sportCategoryInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createSportCategory(token, body.data)
        : adminApi.updateSportCategory(token, id, body.data),
    CATALOG_TAGS,
  );
}

export async function saveCourtAmenity(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CourtAmenity>> {
  await requireAdmin();
  const body = courtAmenityInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createCourtAmenity(token, body.data)
        : adminApi.updateCourtAmenity(token, id, body.data),
    COURT_TAGS,
  );
}

export async function saveCourtService(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CourtService>> {
  await requireAdmin();
  const body = courtServiceInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createCourtService(token, body.data)
        : adminApi.updateCourtService(token, id, body.data),
    COURT_TAGS,
  );
}

export async function saveCourt(id: number | null, input: unknown): Promise<ActionResult<Court>> {
  await requireAdmin();
  const body = courtInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createCourt(token, body.data)
        : adminApi.updateCourt(token, id, body.data),
    CATALOG_TAGS,
  );
}

export async function deleteCourt(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteCourt(token, id), CATALOG_TAGS);
}

const layoutPage = z.string().regex(/^[a-z_]{1,50}$/);

/** Lưu bố cục một trang (thứ tự và bật tắt các khối), rồi làm mới cache để khách thấy ngay */
export async function savePageLayout(
  page: string,
  input: unknown,
): Promise<ActionResult<LayoutAdmin>> {
  await requireAdmin();
  const body = z
    .array(z.object({ key: z.string().min(1).max(50), enabled: z.boolean() }))
    .min(1)
    .max(50)
    .safeParse(input);
  if (!body.success || !layoutPage.safeParse(page).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.savePageLayout(token, page, body.data));
  if (result.ok) updateTag("site-layout");
  return result;
}

/** Đặt lại bố cục của một trang về thứ tự mặc định */
export async function resetPageLayout(page: string): Promise<ActionResult<LayoutAdmin>> {
  await requireAdmin();
  if (!layoutPage.safeParse(page).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.resetPageLayout(token, page));
  if (result.ok) updateTag("site-layout");
  return result;
}

/** Chuông thông báo: đọc 30 thông báo mới nhất (không làm mới trang) */
export async function loadNotifications(): Promise<NotificationFeed | null> {
  const token = await adminToken();
  try {
    return await adminApi.notifications(token);
  } catch (error) {
    if (error instanceof BackendError) return null;
    throw error;
  }
}

/** Đánh dấu một thông báo (hoặc tất cả khi `id` rỗng) đã đọc */
export async function readNotification(id: string | null): Promise<NotificationFeed | null> {
  const token = await adminToken();
  if (id !== null && !z.string().uuid().safeParse(id).success) return null;
  try {
    return await adminApi.readNotification(token, id);
  } catch (error) {
    if (error instanceof BackendError) return null;
    throw error;
  }
}

/** Tìm thành viên theo tên hoặc số điện thoại cho ô "Thành viên" (chỉ đọc, không làm mới trang) */
export async function findCustomers(q: string): Promise<CustomerHit[]> {
  const token = await adminToken();
  const term = q.trim();
  if (term.length < 2 || term.length > 100) return [];
  try {
    return await adminApi.customers(token, term);
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Đặt sân thể thao                                                    */
/* ------------------------------------------------------------------ */

/** Phần tính giá của đơn tạo tại quầy: khung giờ, dịch vụ, phụ thu / giảm giá, tổng sửa tay */
const courtPricingInput = z.object({
  courtId: z.number().int().positive(),
  slots: z
    .array(
      z.object({
        unitId: z.number().int().positive(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startMinute: z.number().int().min(0).max(1439),
        endMinute: z.number().int().min(1).max(2880),
      }),
    )
    .min(1)
    .max(50),
  services: z
    .array(
      z.object({
        serviceId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .max(20),
  adjustments: z
    .array(
      z.object({
        kind: z.enum(["surcharge", "discount"]),
        label: z.string().trim().min(2).max(255),
        amount: z.number().int().min(1).max(1e10),
      }),
    )
    .max(20),
  totalOverride: z.number().int().min(0).max(1e10).optional(),
  customerPackageId: z.number().int().positive().optional(),
  coachId: z.number().int().positive().optional(),
});

const courtBookingInput = courtPricingInput.extend({
  buyer: z.object({
    name: z.string().min(2).max(255),
    phone: z.string().min(9).max(20),
    email: z.string().email().max(255).nullable(),
  }),
  note: text(1000),
  adminNote: text(1000),
  teamName: text(255),
  description: text(2000),
  status: z.enum(["confirmed", "pending"]),
  depositAmount: z.number().int().min(0).max(1e10),
  paidAmount: z.number().int().min(0).max(1e10),
  paymentMethod: z.enum(["cash", "bank_transfer"]),
  corporateAccountId: z.number().int().positive().optional(),
});

/** Xem trước giá của đơn tạo tại quầy; không lưu và không làm mới trang */
export async function previewCourtBooking(
  input: unknown,
): Promise<ActionResult<CourtPricePreview>> {
  await requireAdmin();
  const body = courtPricingInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.previewCourtBooking(token, body.data) };
  } catch (error) {
    if (error instanceof BackendError) {
      return { ok: false, message: error.message, code: error.code };
    }
    throw error;
  }
}

/** Dịch vụ đang bật của sân thể thao, cho form tạo đơn */
export async function loadCourtServices(courtId: number): Promise<CourtBookingService[]> {
  await requireAdmin();
  if (!numericId.safeParse(courtId).success) return [];
  const token = await adminToken();
  try {
    return await adminApi.courtServiceOptions(token, courtId);
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/** Tạo đơn đặt sân tại quầy; backend kiểm tra giờ trống, giờ mở cửa và tính giá theo bảng giá */
export async function saveCourtBooking(input: unknown): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const body = courtBookingInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createCourtBooking(token, body.data));
}

const courtBookingPatch = z.object({
  status: z.enum(["confirmed", "no_show"]).optional(),
  adminNote: text(1000).optional(),
  buyerName: z.string().trim().min(2).max(255).optional(),
  buyerPhone: z.string().trim().min(9).max(20).optional(),
  buyerEmail: z.string().trim().email().max(255).nullable().optional(),
  teamName: text(255).optional(),
  description: text(2000).optional(),
  note: text(1000).optional(),
});

/** Đổi trạng thái đơn đặt sân (xác nhận, hoàn thành, vắng mặt) hoặc sửa ghi chú nội bộ */
export async function changeCourtBooking(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const body = courtBookingPatch.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.updateCourtBooking(token, id, body.data));
}

const courtBookingCollect = z.object({
  amount: z.number().int().positive().max(1e10),
  method: z.enum(["cash", "bank_transfer"]),
  note: text(255).optional(),
});

/** Ghi nhận thu tiền tại quầy; đủ tiền cọc thì đơn chờ thanh toán thành đã xác nhận */
export async function collectCourtBooking(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const body = courtBookingCollect.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.collectCourtBooking(token, id, body.data));
}

/** Nhận sân (đơn đã xác nhận, từ 30 phút trước giờ chơi đến hết giờ); `force` bỏ qua khung giờ để sửa sai sót */
export async function checkInCourtBooking(
  id: number,
  force: boolean,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.checkInCourtBooking(token, id, { force }));
}

/** Trả sân (phải nhận sân trước); đơn chuyển sang hoàn thành */
export async function checkOutCourtBooking(id: number): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.checkOutCourtBooking(token, id));
}

/** Nhận sân bằng nội dung mã QR của khách (máy quét mã gõ vào ô, hoặc nhập tay) */
export async function scanCourtBookingCheckIn(
  payload: string,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const parsed = z.string().trim().min(1).max(100).safeParse(payload);
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.scanCourtBookingCheckIn(token, parsed.data));
}

/**
 * Huỷ đơn đặt sân trực tiếp. `refundAmount` bỏ trống = tiền hoàn theo chính sách của chi nhánh; trả `refundDue` là
 * khoản hoàn chờ xử lý (xác nhận đã hoàn ở trang Hoàn tiền).
 */
export async function cancelCourtBooking(
  id: number,
  reason: string | null,
  refundAmount?: number,
): Promise<ActionResult<CourtBooking & { refundDue: number }>> {
  await requireAdmin();
  const note = text(255).safeParse(reason?.trim() ? reason.trim() : null);
  const refund = z.number().int().min(0).max(1e10).optional().safeParse(refundAmount);
  if (!note.success || !refund.success || !numericId.safeParse(id).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    adminApi.cancelCourtBooking(token, id, { reason: note.data, refundAmount: refund.data }),
  );
}

/** Duyệt (huỷ thật, hoàn theo chính sách tại lúc duyệt) hoặc từ chối yêu cầu huỷ của khách */
export async function reviewCancelRequest(
  id: number,
  decision: "approve" | "reject",
  note: string | null,
): Promise<ActionResult<CourtBooking & { refundDue?: number }>> {
  await requireAdmin();
  const parsed = text(500).safeParse(note?.trim() ? note.trim() : null);
  if (
    !parsed.success ||
    !numericId.safeParse(id).success ||
    !["approve", "reject"].includes(decision)
  ) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.reviewCancelRequest(token, id, decision, parsed.data));
}

const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const courtBlockInput = z.object({
  courtId: z.number().int().positive(),
  unitId: z.number().int().positive().nullable(),
  dateFrom: dateText,
  dateTo: dateText,
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
  reason: text(255),
});

/** Khoá một khoảng giờ của một sân chơi (hoặc cả cơ sở) trong một khoảng ngày; đơn đã đặt không bị huỷ */
export async function saveCourtBlock(input: unknown): Promise<ActionResult<CourtBlockCreated>> {
  await requireAdmin();
  const body = courtBlockInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createCourtBlock(token, body.data));
}

const rescheduleInput = z.object({
  date: dateText,
  startMinute: z.number().int().min(0).max(1439),
  allowPriceDifference: z.boolean(),
  dryRun: z.boolean(),
});

/**
 * Đổi giờ / đổi sân của đơn: dịch cả đơn sao cho khung giờ sớm nhất bắt đầu ở `date` lúc `startMinute`, tuỳ chọn sang
 * (giữ nguyên sân chơi). `dryRun` chỉ tính giá mới và kiểm tra, không lưu (không làm mới trang).
 */
export async function rescheduleCourtBooking(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtRescheduleResult>> {
  await requireAdmin();
  const body = rescheduleInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const call = (token: string) => adminApi.rescheduleCourtBooking(token, id, body.data);
  if (body.data.dryRun) {
    const token = await adminToken();
    try {
      return { ok: true, data: await call(token) };
    } catch (error) {
      if (error instanceof BackendError) {
        return { ok: false, message: error.message, code: error.code };
      }
      throw error;
    }
  }
  return run(call);
}

/** Mở lại: xoá khoá khung giờ */
export async function removeCourtBlock(id: number): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteCourtBlock(token, id));
}

const seriesInput = z.object({
  courtId: z.number().int().positive(),
  unitId: z.number().int().positive(),
  startDate: dateText,
  weeks: z.number().int().min(1).max(26),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
  buyer: z.object({
    name: z.string().min(2).max(255),
    phone: z.string().min(9).max(20),
    email: z.string().email().max(255).nullable(),
  }),
  note: text(1000),
  skipUnavailable: z.boolean(),
  dryRun: z.boolean(),
  services: z
    .array(
      z.object({
        serviceId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .max(20),
  paidNow: z.boolean(),
  paymentMethod: z.enum(["cash", "bank_transfer"]),
});

/**
 * Tạo chuỗi đặt định kỳ (mỗi tuần một đơn cùng sân chơi và khung giờ). `dryRun` chỉ xem ngày nào đặt được, không lưu
 * và không làm mới trang.
 */
export async function saveCourtSeries(input: unknown): Promise<ActionResult<CourtSeriesPlan>> {
  await requireAdmin();
  const body = seriesInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  const call = (token: string) => adminApi.createCourtSeries(token, body.data);
  if (body.data.dryRun) {
    const token = await adminToken();
    try {
      return { ok: true, data: await call(token) };
    } catch (error) {
      if (error instanceof BackendError) {
        return { ok: false, message: error.message, code: error.code };
      }
      throw error;
    }
  }
  return run(call);
}

/** Huỷ các buổi chưa diễn ra của một chuỗi đặt định kỳ */
const priceBoardInput = z.object({
  name: z.string().trim().min(2).max(255),
  note: z.string().max(1000).nullable(),
  scope: z.enum(["units", "courts", "partner"]),
  partnerId: z.string().uuid().optional(),
  courtIds: z.array(z.number().int().positive()).max(100),
  unitIds: z.array(z.number().int().positive()).max(300),
  startDate: dateText.nullable(),
  endDate: dateText.nullable(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable(),
  priority: z.number().int().min(0).max(100),
  isActive: z.boolean(),
  type: z.enum(["percentage", "fixed"]),
  value: z.number().min(-1e9).max(1e9),
  timeslotIds: z.array(z.number().int().positive()).max(200).nullable(),
  presetCode: z.enum(["weekend", "holiday", "low_hours", "opening"]).optional(),
});

/** Tạo (`id` null) hoặc sửa một bảng giá nâng cao; bật mà trùng bảng cùng độ ưu tiên và phạm vi bị từ chối */
export async function savePriceBoard(
  id: number | null,
  input: unknown,
): Promise<ActionResult<PriceBoard>> {
  await requireAdmin();
  const body = priceBoardInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createPriceBoard(token, body.data)
        : adminApi.updatePriceBoard(token, id, body.data),
    CATALOG_TAGS,
  );
}

/** Xem trước một bảng giá (không lưu, không làm mới trang); `boardId` là bảng đang sửa */
export async function previewPriceBoard(
  input: unknown,
  boardId: number | null,
): Promise<ActionResult<PriceBoardPreview>> {
  await requireAdmin();
  const body = priceBoardInput.safeParse(input);
  if (!body.success || (boardId !== null && !numericId.safeParse(boardId).success)) {
    return { ok: false, message: INVALID };
  }
  const token = await adminToken();
  try {
    return {
      ok: true,
      data: await adminApi.previewPriceBoard(token, body.data, boardId ?? undefined),
    };
  } catch (error) {
    if (error instanceof BackendError) {
      return { ok: false, message: error.message, code: error.code };
    }
    throw error;
  }
}

/** Bật hoặc tắt một bảng giá (bật mà trùng bảng khác bị từ chối) */
export async function setPriceBoardActive(
  id: number,
  active: boolean,
): Promise<ActionResult<PriceBoard>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run(async (token) => {
    const board = await adminApi.priceBoard(token, id);
    return adminApi.updatePriceBoard(token, id, {
      name: board.name,
      note: board.note,
      scope: board.scope,
      partnerId: board.partner?.id,
      courtIds: board.courts.map((court) => court.id),
      unitIds: board.units.map((unit) => unit.id),
      startDate: board.startDate,
      endDate: board.endDate,
      weekdays: board.weekdays,
      priority: board.priority,
      isActive: active,
      type: board.type,
      value: board.value,
      timeslotIds: board.timeslotIds,
      ...(board.presetCode
        ? { presetCode: board.presetCode as PriceBoardInput["presetCode"] }
        : {}),
    });
  }, CATALOG_TAGS);
}

/** Nhân bản bảng giá (thêm "(copy)", mặc định tắt) */
export async function duplicatePriceBoard(id: number): Promise<ActionResult<PriceBoard>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.duplicatePriceBoard(token, id));
}

/** Xoá bảng giá; đơn đã đặt giữ giá cũ */
export async function deletePriceBoard(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deletePriceBoard(token, id), CATALOG_TAGS);
}

const courtExtraInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("service"),
    serviceId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(100),
  }),
  z.object({
    kind: z.enum(["surcharge", "discount"]),
    label: z.string().trim().min(2).max(255),
    amount: z.number().int().min(1).max(1e10),
  }),
]);

/** Thêm dịch vụ, phụ thu hoặc giảm giá vào đơn đặt sân; tổng tiền của đơn đổi theo */
export async function addCourtBookingExtra(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const body = courtExtraInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.addCourtBookingExtra(token, id, body.data));
}

/** Gỡ một khoản phát sinh (không gỡ được khoản đã thu) */
export async function removeCourtBookingExtra(
  id: number,
  extraId: number,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success || !numericId.safeParse(extraId).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.removeCourtBookingExtra(token, id, extraId));
}

const courtAddSlotInput = z.object({
  unitId: z.number().int().positive(),
  date: dateText,
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(2880),
});

/** Thêm một khung giờ vào đơn đặt sân (giá theo bảng giá của sân) */
export async function addCourtBookingSlot(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const body = courtAddSlotInput.safeParse(input);
  if (
    !body.success ||
    !numericId.safeParse(id).success ||
    body.data.startMinute >= body.data.endMinute
  ) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.addCourtBookingSlots(token, id, { slots: [body.data] }));
}

/** Hoàn tiền 100% do thời tiết cho một đơn bị ảnh hưởng */
export async function weatherRefundCourtBooking(
  id: number,
): Promise<ActionResult<CourtBooking & { refundDue: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.weatherRefundCourtBooking(token, id));
}

const weatherRescheduleInput = z.object({
  date: dateText,
  startMinute: z.number().int().min(0).max(1439),
  fee: z.number().int().min(0).max(100_000_000),
  dryRun: z.boolean(),
});

/** Đổi lịch do thời tiết cho một đơn đủ điều kiện, có thể thu phí đổi lịch */
export async function weatherRescheduleCourtBooking(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtRescheduleResult>> {
  await requireAdmin();
  const body = weatherRescheduleInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.weatherRescheduleCourtBooking(token, id, body.data));
}

export async function cancelCourtSeries(
  id: number,
  reason: unknown,
): Promise<ActionResult<CourtSeriesCancelResult>> {
  await requireAdmin();
  const note = text(255).safeParse(reason ?? null);
  if (!note.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.cancelCourtSeries(token, id, { reason: note.data }));
}

const refundComplete = z.object({
  method: z.enum(["cash", "bank_transfer"]),
  note: text(255).optional(),
});

/** Xác nhận đã hoàn tiền cho khách (tiền mặt hoặc chuyển khoản) */
export async function completeCourtRefund(
  id: number,
  input: unknown,
): Promise<ActionResult<{ id: number; status: "paid" }>> {
  await requireAdmin();
  const body = refundComplete.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.completeCourtRefund(token, id, body.data));
}

const customerId = z.string().uuid();

/** Khoá hoặc mở lại tài khoản khách */
export async function changeCustomerStatus(
  id: string,
  status: unknown,
): Promise<ActionResult<AdminCustomerDetail>> {
  await requireAdmin();
  const parsed = z.enum(["active", "inactive"]).safeParse(status);
  if (!parsed.success || !customerId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.setCustomerStatus(token, id, parsed.data));
}

const customerFields = z.object({
  fullName: z.string().trim().min(2).max(255),
  dateOfBirth: z.union([z.iso.date(), z.literal("")]).optional(),
});

/** Tạo khách mới (khách đến sân trực tiếp) */
export async function createCustomer(input: unknown): Promise<ActionResult<AdminCustomerDetail>> {
  await requireAdmin();
  const parsed = customerFields
    .extend({ phone: z.string().trim().min(1).max(20) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const { dateOfBirth, ...rest } = parsed.data;
  return run((token) =>
    adminApi.createCustomer(token, { ...rest, dateOfBirth: dateOfBirth || null }),
  );
}

/** Gán một mã giảm giá cho nhiều khách đã chọn */
export async function assignCouponToCustomers(
  couponId: number,
  customerIds: string[],
): Promise<ActionResult<{ assigned: number; skipped: number }>> {
  await requireAdmin();
  const parsed = z
    .object({
      couponId: z.number().int().positive(),
      customerIds: z.array(z.string().uuid()).min(1).max(500),
    })
    .safeParse({ couponId, customerIds });
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.assignCouponToCustomers(token, parsed.data));
}

/** Sửa họ tên, ngày sinh, số điện thoại và xác thực số của khách */
export async function updateCustomer(
  id: string,
  input: unknown,
): Promise<ActionResult<AdminCustomerDetail>> {
  await requireAdmin();
  const parsed = customerFields
    .extend({
      phone: z.string().trim().min(1).max(20).optional(),
      phoneVerified: z.boolean().optional(),
    })
    .safeParse(input);
  if (!parsed.success || !customerId.safeParse(id).success) return { ok: false, message: INVALID };
  const { dateOfBirth, ...rest } = parsed.data;
  return run((token) =>
    adminApi.updateCustomer(token, id, { ...rest, dateOfBirth: dateOfBirth || null }),
  );
}

/** Khôi phục khách đã xoá */
export async function restoreCustomer(id: string): Promise<ActionResult<AdminCustomerDetail>> {
  await requireAdmin();
  if (!customerId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.restoreCustomer(token, id));
}

/** Xoá khách (xoá mềm) */
export async function deleteCustomer(id: string): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!customerId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteCustomer(token, id));
}

/**
 * Lưới NGÀY × KHUNG GIỜ của một sân chơi (chỉ đọc, không làm mới trang) cho form tạo đơn: 14 ngày từ `from`
 * (mặc định hôm nay), mỗi ô có giá và trạng thái trống, đã đặt, đang giữ, đã qua.
 */
export async function loadCourtCalendar(
  courtId: number,
  unitId: number,
  from?: string,
): Promise<CourtCalendar | null> {
  await adminToken();
  if (!numericId.safeParse(courtId).success || !numericId.safeParse(unitId).success) return null;
  if (from !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(from)) return null;
  try {
    return await adminApi.courtCalendar(courtId, unitId, from);
  } catch (error) {
    if (error instanceof BackendError) return null;
    throw error;
  }
}

/** Sân chơi (Sân 1 … Sân N) của một chi nhánh, cho ô "Chọn sân" (chỉ đọc) */
export async function loadCourtUnits(courtId: number): Promise<{ id: number; name: string }[]> {
  const token = await adminToken();
  if (!numericId.safeParse(courtId).success) return [];
  try {
    const court = await adminApi.court(token, courtId);
    return court.units.map((unit) => ({ id: unit.id, name: unit.name }));
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Thư viện ảnh: sửa thẻ SEO, xoá, xem nơi đang dùng (tải lên đi qua /api/admin/media) */
/* ------------------------------------------------------------------ */

const mediaMetaInput = z.object({ altText: text(255), title: text(255), caption: text(1000) });

/** Sửa alt / title / caption của ảnh */
export async function saveMedia(id: number, input: unknown): Promise<ActionResult<MediaImage>> {
  await requireAdmin();
  const body = mediaMetaInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.updateMedia(token, id, body.data));
}

/** Xoá ảnh chưa dùng (backend từ chối khi ảnh đang dùng hoặc đang xử lý) */
export async function deleteMedia(id: number): Promise<ActionResult<null>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteMedia(token, id));
}

/** Tạo kích thước desktop / tablet / mobile cho ảnh (cỡ đã có thì bỏ qua, trừ khi tạo lại) */
export async function generateMediaVariants(
  ids: number[],
  sizes: MediaVariantKey[] = [],
  force = false,
): Promise<ActionResult<MediaVariantResult[]>> {
  await requireAdmin();
  const parsed = z
    .object({
      ids: z.array(numericId).min(1).max(VARIANT_BATCH),
      sizes: z.array(z.enum(["desktop", "tablet", "mobile"])),
    })
    .safeParse({ ids, sizes });
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.generateMediaVariants(token, { ...parsed.data, force }));
}

/** Gỡ ảnh khỏi các nơi đang dùng (khoá lấy từ `loadMediaUsage`); ảnh không bị xoá */
export async function detachMediaUsage(
  id: number,
  keys: string[],
): Promise<ActionResult<{ detached: number }>> {
  await requireAdmin();
  const parsed = z.array(z.string().min(3).max(80)).min(1).max(100).safeParse(keys);
  if (!parsed.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.detachMedia(token, id, parsed.data));
  if (result.ok) refresh();
  return result;
}

/** Số ảnh tối đa mỗi lần xoá hàng loạt (khớp BULK_DELETE_MAX ở backend) */
const BULK_DELETE_MAX = 100;

/** Xoá nhiều ảnh chưa dùng; ảnh đang dùng hoặc đang xử lý được backend bỏ qua và báo lại */
export async function deleteMediaMany(ids: number[]): Promise<ActionResult<MediaBulkResult>> {
  await requireAdmin();
  const parsed = z.array(numericId).min(1).max(BULK_DELETE_MAX).safeParse(ids);
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteMediaMany(token, parsed.data));
}

/** Khôi phục nhiều ảnh từ thùng rác (bỏ qua ảnh đã mất file) */
export async function restoreMediaMany(ids: number[]): Promise<ActionResult<MediaBulkResult>> {
  await requireAdmin();
  const parsed = z.array(numericId).min(1).max(BULK_DELETE_MAX).safeParse(ids);
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.restoreMediaMany(token, parsed.data));
}

/** Xoá vĩnh viễn nhiều ảnh trong thùng rác: dọn file và xoá hẳn dòng khỏi database, không hoàn tác được */
export async function purgeMediaMany(ids: number[]): Promise<ActionResult<MediaBulkResult>> {
  await requireAdmin();
  const parsed = z.array(numericId).min(1).max(BULK_DELETE_MAX).safeParse(ids);
  if (!parsed.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.purgeMediaMany(token, parsed.data));
}

/** Dọn sạch thùng rác: xoá vĩnh viễn mọi ảnh trong đó (backend giới hạn mỗi lần) */
export async function emptyMediaTrash(): Promise<ActionResult<MediaBulkResult>> {
  await requireAdmin();
  return run((token) => adminApi.emptyMediaTrash(token));
}

/** Tạo thư mục ảnh (gốc hoặc con của `parentId`); đường dẫn không dấu do backend sinh từ tên */
export async function createMediaFolder(
  name: string,
  parentId: number | null,
): Promise<ActionResult<MediaFolder>> {
  await requireAdmin();
  const parsed = z
    .object({ name: z.string().trim().min(1).max(60), parentId: numericId.nullable() })
    .safeParse({ name, parentId });
  if (!parsed.success) return { ok: false, message: "Tên thư mục cần 1-60 ký tự." };
  return run((token) => adminApi.createMediaFolder(token, parsed.data));
}

/**
 * Bảo đảm có chuỗi thư mục con `names` dưới `parentId` (tạo phần còn thiếu, dùng lại phần đã có) khi tải cả thư mục
 * lên. Không làm mới trang: khu tải lên tự làm mới sau khi tạo xong mọi thư mục.
 */
export async function ensureMediaFolderChain(
  parentId: number | null,
  names: string[],
): Promise<ActionResult<{ id: number; path: string; created: number }>> {
  await requireAdmin();
  const parsed = z
    .object({
      parentId: numericId.nullable(),
      names: z.array(z.string().trim().min(1).max(60)).min(1).max(3),
    })
    .safeParse({ parentId, names });
  if (!parsed.success) return { ok: false, message: "Tên thư mục cần 1-60 ký tự." };
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.ensureMediaFolders(token, parsed.data) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Xoá nhiều thư mục ảnh: chỉ thư mục rỗng, không còn thư mục con và không phải thư mục hệ thống */
export async function deleteMediaFolders(
  ids: number[],
): Promise<ActionResult<MediaFolderBulkResult>> {
  await requireAdmin();
  if (!z.array(numericId).min(1).max(100).safeParse(ids).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.deleteMediaFolders(token, ids));
}

/** Nơi ảnh đang được dùng (chỉ đọc), cho ngăn chi tiết ảnh */
export async function loadMediaUsage(id: number): Promise<MediaUsage[]> {
  const token = await adminToken();
  if (!numericId.safeParse(id).success) return [];
  try {
    return (await adminApi.mediaUsage(token, id)).items;
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

const priceTemplateInput = z.object({
  name: z.string().min(1).max(255),
  note: z.string().max(2000).nullable(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(100000),
  partnerId: z.string().uuid().nullable(),
  slots: unitSlotsInput.min(1),
});

/** Tạo (`id` null) hoặc sửa một mẫu giá */
export async function savePriceTemplate(
  id: number | null,
  input: unknown,
): Promise<ActionResult<PriceTemplate>> {
  await requireAdmin();
  const body = priceTemplateInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createPriceTemplate(token, body.data)
      : adminApi.updatePriceTemplate(token, id, body.data),
  );
}

/** Xoá mẫu giá; sân đã áp mẫu không bị ảnh hưởng */
export async function deletePriceTemplate(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deletePriceTemplate(token, id));
}

export async function duplicatePriceTemplate(id: number): Promise<ActionResult<PriceTemplate>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.duplicatePriceTemplate(token, id));
}

/** Bật hoặc tắt mẫu giá (mẫu tắt không áp được vào sân) */
export async function setPriceTemplateActive(
  id: number,
  active: boolean,
): Promise<ActionResult<PriceTemplate>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run(async (token) => {
    const template = await adminApi.priceTemplate(token, id);
    return adminApi.updatePriceTemplate(token, id, {
      name: template.name,
      note: template.note,
      isActive: active,
      sortOrder: template.sortOrder,
      partnerId: template.partner?.id ?? null,
      slots: template.slots,
    });
  });
}

const priceTemplateApplyInput = z.object({
  courtIds: z.array(z.number().int().positive()).min(1).max(50),
  mode: z.enum(["replace", "merge"]),
});

/** Áp mẫu vào bảng giá của các sân đã chọn (thay thế hoặc gộp) */
export async function applyPriceTemplate(
  id: number,
  input: unknown,
): Promise<ActionResult<{ applied: { id: number; name: string }[] }>> {
  await requireAdmin();
  const body = priceTemplateApplyInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.applyPriceTemplate(token, id, body.data), CATALOG_TAGS);
}

const boardFromTemplateInput = z.object({
  courtIds: z.array(z.number().int().positive()).min(1).max(100),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable(),
  priority: z.number().int().min(0).max(100),
  isActive: z.boolean(),
});

/** Tạo bảng giá nâng cao từ một mẫu giá, có bộ giá riêng của mẫu */
export async function createPriceBoardFromTemplate(
  id: number,
  input: unknown,
): Promise<ActionResult<PriceBoard>> {
  await requireAdmin();
  const body = boardFromTemplateInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createPriceBoardFromTemplate(token, id, body.data), CATALOG_TAGS);
}

const bankAccountInput = z.object({
  partnerId: z.string().uuid(),
  bankCode: z.string().max(20),
  bankBin: z.string().max(6),
  accountNumber: z.string().max(20),
  accountHolder: z.string().max(255),
  note: text(255),
  isActive: z.boolean(),
});

/** Thêm (id rỗng) hoặc sửa tài khoản ngân hàng nhận tiền của đối tác; kiểm tra BIN và số tài khoản ở backend */
export async function saveBankAccount(
  id: number | null,
  input: unknown,
): Promise<ActionResult<BankAccount>> {
  await requireAdmin();
  const body = bankAccountInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createBankAccount(token, body.data)
      : adminApi.updateBankAccount(token, id, body.data),
  );
}

/** Xoá tài khoản ngân hàng; đã có giao dịch liên kết thì backend từ chối và gợi ý tắt */
export async function deleteBankAccount(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteBankAccount(token, id));
}

const courtCouponInput = z.object({
  code: z.string().min(2).max(50),
  name: z.string().min(1).max(255),
  description: z.string().max(500).nullable(),
  type: z.enum(["percentage", "fixed"]),
  value: z.number().int().min(0).max(1_000_000_000),
  applyType: z.enum(["all_courts", "specific_court", "specific_slot"]),
  courtId: z.number().int().positive().nullable(),
  timeSlotIds: z.array(z.number().int().positive()).max(200),
  minOrderValue: z.number().int().min(0).nullable(),
  maxDiscount: z.number().int().min(0).nullable(),
  usageLimit: z.number().int().min(1).nullable(),
  startAt: z.string().min(1),
  endAt: z.string().nullable(),
  isActive: z.boolean(),
  customerId: z.string().uuid().nullable(),
});

/** Tạo (`id` null) hoặc sửa một mã giảm giá đặt sân */
export async function saveCourtCoupon(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CourtCoupon>> {
  await requireAdmin();
  const body = courtCouponInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createCourtCoupon(token, body.data)
        : adminApi.updateCourtCoupon(token, id, body.data),
    PROMOTION_TAGS,
  );
}

/** Xoá mã chưa dùng; mã đã dùng backend từ chối, chỉ tắt được */
export async function deleteCourtCoupon(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteCourtCoupon(token, id), PROMOTION_TAGS);
}

/** Bật hoặc tắt mã giảm giá */
export async function setCourtCouponActive(
  id: number,
  active: boolean,
): Promise<ActionResult<CourtCoupon>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run(async (token) => {
    const coupon = await adminApi.courtCoupon(token, id);
    return adminApi.updateCourtCoupon(token, id, {
      code: coupon.code,
      name: coupon.name,
      description: coupon.description,
      type: coupon.type,
      value: coupon.value,
      applyType: coupon.applyType,
      courtId: coupon.courtId,
      timeSlotIds: coupon.timeSlotIds,
      minOrderValue: coupon.minOrderValue,
      maxDiscount: coupon.maxDiscount,
      usageLimit: coupon.usageLimit,
      startAt: coupon.startAt ?? new Date().toISOString(),
      endAt: coupon.endAt,
      isActive: active,
      customerId: coupon.customerId,
    });
  }, PROMOTION_TAGS);
}

const courtPromotionInput = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).nullable(),
  labelClient: z.string().max(100).nullable(),
  imageId: z.number().int().positive().nullable(),
  type: z.enum(["percentage", "fixed", "increase_percentage", "increase_fixed"]),
  value: z.number().int().min(0).max(1_000_000_000),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  isActive: z.boolean(),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  excludedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(366),
  timeRanges: z
    .array(
      z.object({
        start: z.string().regex(/^\d{2}:\d{2}$/),
        end: z.string().regex(/^\d{2}:\d{2}$/),
      }),
    )
    .max(10),
  courtId: z.number().int().positive(),
  unitIds: z.array(z.number().int().positive()).max(100),
  timeSlotIds: z.array(z.number().int().positive()).max(200),
});

/** Tạo (`id` null) hoặc sửa một khuyến mãi theo khung giờ */
export async function saveCourtPromotion(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CourtPromotion>> {
  await requireAdmin();
  const body = courtPromotionInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run(
    (token) =>
      id === null
        ? adminApi.createCourtPromotion(token, body.data)
        : adminApi.updateCourtPromotion(token, id, body.data),
    CATALOG_TAGS,
  );
}

export async function deleteCourtPromotion(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteCourtPromotion(token, id), CATALOG_TAGS);
}

/** Bật hoặc tắt khuyến mãi */
export async function setCourtPromotionActive(
  id: number,
  active: boolean,
): Promise<ActionResult<CourtPromotion>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run(async (token) => {
    const promo = await adminApi.courtPromotion(token, id);
    if (promo.courtId === null)
      throw new BackendError(409, "promotion_empty", "Khuyến mãi chưa gắn sân.");
    return adminApi.updateCourtPromotion(token, id, {
      name: promo.name,
      description: promo.description,
      labelClient: promo.labelClient,
      imageId: promo.image?.id ?? null,
      type: promo.type,
      value: promo.value,
      startAt: promo.startAt,
      endAt: promo.endAt,
      isActive: active,
      days: promo.days,
      excludedDates: promo.excludedDates,
      timeRanges: promo.timeRanges,
      courtId: promo.courtId,
      unitIds: promo.unitIds,
      timeSlotIds: promo.timeSlotIds,
    });
  }, CATALOG_TAGS);
}

/** Xoá hẳn một hoặc nhiều đơn đặt sân (không khôi phục được) */
export async function deleteCourtBookings(
  ids: number[],
): Promise<ActionResult<{ deleted: { id: number; code: string }[]; notFound: number[] }>> {
  await requireAdmin();
  const parsed = z.array(numericId).min(1).max(100).safeParse(ids);
  if (!parsed.success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.deleteCourtBookings(token, parsed.data));
  if (result.ok) refresh();
  return result;
}

/** Gỡ phản hồi công khai đã đăng cho một đánh giá */
export async function removeCourtRatingReply(id: number): Promise<ActionResult<CourtRating>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.removeCourtRatingReply(token, id));
  if (result.ok) refresh();
  return result;
}

/** Trả lời công khai một đánh giá (bắt buộc có nội dung) */
export async function replyCourtRating(
  id: number,
  reply: string,
): Promise<ActionResult<CourtRating>> {
  await requireAdmin();
  const body = z.string().trim().min(1).max(1000).safeParse(reply);
  if (!body.success) return { ok: false, message: "Nhập nội dung phản hồi." };
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.replyCourtRating(token, id, body.data));
  if (result.ok) refresh();
  return result;
}

/** Ẩn hoặc hiện lại một đánh giá (ẩn thì không tính vào điểm trung bình) */
export async function moderateCourtRating(
  id: number,
  hidden: boolean,
): Promise<ActionResult<CourtRating>> {
  await requireAdmin();
  if (typeof hidden !== "boolean" || !numericId.safeParse(id).success) {
    return { ok: false, message: INVALID };
  }
  const result = await run((token) => adminApi.moderateCourtRating(token, id, hidden));
  if (result.ok) refresh();
  return result;
}

export async function deleteCourtRating(id: number): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.deleteCourtRating(token, id));
  if (result.ok) refresh();
  return result;
}

/** Xuất hoá đơn VAT cho một yêu cầu đang chờ; khách được báo */
export async function issueCourtInvoice(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtInvoiceRequest>> {
  await requireAdmin();
  const body = z
    .object({
      number: z.string().trim().min(1).max(50),
      fileUrl: z.string().trim().url().max(500).nullable(),
      filePath: z.string().max(100).nullable().optional(),
    })
    .safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.issueCourtInvoice(token, id, body.data));
  if (result.ok) refresh();
  return result;
}

/** Từ chối yêu cầu hoá đơn kèm lý do; khách được báo và gửi lại được */
export async function rejectCourtInvoice(
  id: number,
  reason: string,
): Promise<ActionResult<CourtInvoiceRequest>> {
  await requireAdmin();
  const body = z.string().trim().min(1).max(500).safeParse(reason);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) =>
    adminApi.rejectCourtInvoice(token, id, { reason: body.data }),
  );
  if (result.ok) refresh();
  return result;
}

const packagePlanInput = z.object({
  courtId: z.number().int().positive(),
  unitIds: z.array(z.number().int().positive()).max(100),
  name: z.string().trim().min(1).max(255),
  sessionsCount: z.number().int().min(1).max(1000),
  price: z.number().int().min(0).max(1_000_000_000),
  validityDays: z.number().int().min(1).max(3650).nullable(),
  isActive: z.boolean(),
});

/** Tạo (`id` null) hoặc sửa một gói nhiều buổi bán sẵn */
export async function saveCourtPackagePlan(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CourtPackagePlan>> {
  await requireAdmin();
  const body = packagePlanInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  const result = await run((token) => adminApi.saveCourtPackagePlan(token, id, body.data));
  if (result.ok) refresh();
  return result;
}

/** Xoá gói bán sẵn; gói khách đã mua giữ nguyên */
export async function deleteCourtPackagePlan(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.deleteCourtPackagePlan(token, id));
  if (result.ok) refresh();
  return result;
}

/** Bán gói cho khách bằng họ tên và số điện thoại (trùng khách đã đăng ký thì gắn vào tài khoản) */
export async function sellCourtPackage(
  input: unknown,
): Promise<ActionResult<CourtCustomerPackage>> {
  await requireAdmin();
  const body = z
    .object({
      planId: z.number().int().positive(),
      buyerName: z.string().trim().min(1).max(255),
      buyerPhone: z.string().trim().min(8).max(20),
      pricePaid: z.number().int().min(0).max(1_000_000_000).optional(),
    })
    .safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.sellCourtPackage(token, body.data));
  if (result.ok) refresh();
  return result;
}

/** Sửa tay gói đã bán: tên, số điện thoại, số buổi còn lại, hạn dùng (null là không hết hạn) */
export async function saveSoldCourtPackage(
  id: number,
  input: unknown,
): Promise<ActionResult<CourtCustomerPackage>> {
  await requireAdmin();
  const body = z
    .object({
      buyerName: z.string().trim().min(1).max(150),
      buyerPhone: z.string().trim().min(8).max(20),
      sessionsRemaining: z.number().int().min(0).max(1000),
      expiresAt: z.string().datetime({ offset: true }).nullable(),
    })
    .safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.editSoldCourtPackage(token, id, body.data));
  if (result.ok) refresh();
  return result;
}

/** Lịch sử dùng của một gói đã bán (chỉ đọc, không làm mới trang) */
export async function loadPackageRedemptions(id: number): Promise<PackageRedemption[] | null> {
  const token = await adminToken();
  if (!numericId.safeParse(id).success) return null;
  try {
    return (await adminApi.soldCourtPackageRedemptions(token, id)).items;
  } catch (error) {
    if (error instanceof BackendError) return null;
    throw error;
  }
}

/** Gói nhiều buổi còn dùng được của khách (theo số điện thoại) cho một sân, để chọn "dùng gói" khi tạo đơn */
export async function loadUsablePackages(
  phone: string,
  courtId: number,
  unitIds: number[],
): Promise<CourtCustomerPackage[]> {
  await requireAdmin();
  const body = z
    .object({
      phone: z.string().trim().min(8).max(20),
      courtId: z.number().int().positive(),
      unitIds: z.array(z.number().int().positive()).max(100),
    })
    .safeParse({ phone, courtId, unitIds });
  if (!body.success) return [];
  try {
    const token = await adminToken();
    const result = await adminApi.usableCourtPackages(token, {
      phone: body.data.phone,
      courtId: body.data.courtId,
      ...(body.data.unitIds.length > 0 ? { unitIds: body.data.unitIds.join(",") } : {}),
    });
    return result.items;
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/** Duyệt biên lai chuyển khoản: ghi nhận tiền còn thiếu và xác nhận đơn, khách được báo */
export async function approveCourtTransfer(id: number): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.approveCourtTransfer(token, id));
  if (result.ok) refresh();
  return result;
}

/** Từ chối biên lai chưa hợp lệ kèm lý do: khách tải lại, đơn không bị huỷ */
export async function rejectCourtTransfer(
  id: number,
  reason: string,
): Promise<ActionResult<CourtBooking>> {
  await requireAdmin();
  const text = z.string().trim().max(500).safeParse(reason);
  if (!text.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.rejectCourtTransfer(token, id, text.data));
  if (result.ok) refresh();
  return result;
}

const roleInput = z.object({
  name: z.string().min(2).max(50),
  permissions: z.array(z.string().max(100)).max(200),
});

/** Thêm (id rỗng) hoặc sửa vai trò và quyền; backend kiểm tra tên quyền và chặn sửa vai trò toàn quyền */
export async function saveRole(
  id: number | null,
  input: unknown,
): Promise<ActionResult<AdminRole>> {
  await requireAdmin();
  const body = roleInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null ? adminApi.createRole(token, body.data) : adminApi.updateRole(token, id, body.data),
  );
}

export async function deleteRole(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteRole(token, id));
}

const staffInput = z.object({
  fullName: z.string().trim().min(2).max(255),
  email: z.string().trim().email().max(255),
  phone: z.string().max(30),
  password: z.string().max(100),
  employeeCode: z.string().max(50).optional(),
  hireDate: z.union([z.iso.date(), z.literal("")]).optional(),
  gender: z.enum(["male", "female", "other", ""]).optional(),
  address: z.string().max(255).optional(),
  roles: z.array(z.string().max(255)).max(20).optional(),
});

/** Tạo (id = null) hoặc sửa tài khoản nhân viên; mật khẩu để trống khi sửa thì giữ nguyên */
export async function saveStaff(
  id: string | null,
  input: z.infer<typeof staffInput>,
): Promise<ActionResult<StaffUser>> {
  await requireAdmin();
  const parsed = staffInput.safeParse(input);
  if (!parsed.success || (id !== null && !z.string().uuid().safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.saveStaff(token, id, parsed.data));
}

const CMS_RESOURCES = z.enum([
  "cms-menus",
  "cms-pages",
  "cms-forms",
  "cms-form-submissions",
  "cms-faqs",
  "cms-companies",
  "cms-footers",
]);

export type CmsOp =
  | { op: "save"; resource: string; id: number | null; body: unknown }
  | { op: "delete"; resource: string; id: number }
  | { op: "menuItems"; id: number; body: unknown }
  | { op: "viewed"; id: number; viewed: boolean };

/** Mọi thao tác ghi của mục Nội dung website: đường dẫn cố định theo `op`, dữ liệu do backend kiểm tra lại bằng zod */
export async function cmsCall(input: CmsOp): Promise<ActionResult<unknown>> {
  await requireAdmin();
  if ("id" in input && input.id !== null && !numericId.safeParse(input.id).success) {
    return { ok: false, message: INVALID };
  }
  const send = async (path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) => {
    const result = await run((token) => adminApi.cmsSend(token, path, method, body));
    // Chân trang website lấy từ công ty, menu và chân trang: làm mới ngay khi admin sửa
    if (result.ok && /^cms-(footers|companies|menus)/.test(path)) updateTag("site-footer");
    if (result.ok && path.startsWith("cms-menus")) updateTag("site-menus");
    if (result.ok && path.startsWith("cms-faqs")) updateTag("site-faqs");
    if (result.ok && path.startsWith("cms-forms")) updateTag("site-forms");
    return result;
  };
  switch (input.op) {
    case "save": {
      const resource = CMS_RESOURCES.safeParse(input.resource);
      if (!resource.success || resource.data === "cms-form-submissions") {
        return { ok: false, message: INVALID };
      }
      return input.id === null
        ? send(resource.data, "POST", input.body)
        : send(`${resource.data}/${input.id}`, "PUT", input.body);
    }
    case "delete": {
      const resource = CMS_RESOURCES.safeParse(input.resource);
      if (!resource.success) return { ok: false, message: INVALID };
      return send(`${resource.data}/${input.id}`, "DELETE");
    }
    case "menuItems":
      return send(`cms-menus/${input.id}/items`, "PUT", input.body);
    case "viewed":
      return send(`cms-form-submissions/${input.id}/viewed`, "PUT", { viewed: input.viewed });
  }
}

/** Đọc chi tiết menu hoặc biểu mẫu khi mở hộp thoại sửa (danh sách chỉ có thông tin tóm tắt) */
export async function cmsDetail(
  resource: "cms-menus" | "cms-forms" | "cms-footers",
  id: number,
): Promise<ActionResult<unknown>> {
  await requireAdmin();
  if (
    !numericId.safeParse(id).success ||
    !["cms-menus", "cms-forms", "cms-footers"].includes(resource)
  ) {
    return { ok: false, message: INVALID };
  }
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.cmsGet<unknown>(token, `${resource}/${id}`) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

/**
 * Khối "Tình trạng sân" ở Tổng quan. Đọc không làm mới trang (màn tự hỏi lại định kỳ và giữ trạng thái chọn ô); ghi thì
 * kiểm tra quyền, đầu vào và trả lỗi dạng thông báo.
 */
async function board<T>(call: (token: string) => Promise<T>): Promise<ActionResult<T>> {
  await requireAdmin();
  const token = await adminToken();
  try {
    return { ok: true, data: await call(token) };
  } catch (error) {
    if (error instanceof BackendError)
      return { ok: false, message: error.message, code: error.code };
    throw error;
  }
}

export const boardOverview = async (): Promise<ActionResult<BoardOverview>> =>
  board((token) => adminApi.boardOverview(token));

export async function boardGrid(
  courtId: number,
  days: number,
  offset = 0,
): Promise<ActionResult<BoardGrid>> {
  if (
    !numericId.safeParse(courtId).success ||
    !z.number().int().min(1).max(15).safeParse(days).success ||
    !z.number().int().min(0).max(180).safeParse(offset).success
  ) {
    return { ok: false, message: INVALID };
  }
  return board((token) => adminApi.boardGrid(token, courtId, days, offset));
}

const boardCells = z
  .array(z.object({ timeSlotId: numericId, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .min(1)
  .max(300);

/** Khoá hoặc mở khoá hàng loạt các ô khung giờ × ngày của một sân chơi */
export async function boardBlockSlots(
  unitId: number,
  mode: "block" | "unblock",
  slots: unknown,
): Promise<ActionResult<{ ok: true; count: number }>> {
  const cells = boardCells.safeParse(slots);
  if (!numericId.safeParse(unitId).success || !cells.success)
    return { ok: false, message: INVALID };
  return board((token) => adminApi.boardBlock(token, unitId, mode, cells.data));
}

export async function boardQuickInfo(id: number): Promise<ActionResult<BoardQuick>> {
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return board((token) => adminApi.boardQuick(token, id));
}

export async function boardSaveNote(id: number, description: string) {
  if (!numericId.safeParse(id).success || description.length > 500) {
    return { ok: false as const, message: INVALID };
  }
  return board((token) => adminApi.boardNote(token, id, description));
}

export async function boardUnitStats(
  unitId: number,
  year?: number,
): Promise<ActionResult<BoardStats>> {
  if (!numericId.safeParse(unitId).success) return { ok: false, message: INVALID };
  return board((token) => adminApi.boardStats(token, unitId, year));
}

export async function boardUnitPricing(unitId: number): Promise<ActionResult<BoardPricing>> {
  if (!numericId.safeParse(unitId).success) return { ok: false, message: INVALID };
  return board((token) => adminApi.boardPricing(token, unitId));
}

const pricingInput = z.object({
  fullBookingDiscount: z.string().trim().max(30).nullable(),
  bulkDiscountRules: z.array(z.object({ slots: z.number().int(), discount: z.number() })).max(20),
  slots: z
    .array(
      z.object({
        id: numericId,
        price: z.number().int().min(0).max(1_000_000_000),
        promotionIds: z.array(numericId).max(30),
      }),
    )
    .max(60),
});

export async function boardSavePricing(
  unitId: number,
  input: unknown,
): Promise<ActionResult<BoardPricing>> {
  const body = pricingInput.safeParse(input);
  if (!numericId.safeParse(unitId).success || !body.success) return { ok: false, message: INVALID };
  return board((token) => adminApi.boardSavePricing(token, unitId, body.data));
}

const chatId = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/);

/**
 * Chat chăm sóc khách. Đọc không gọi `run` (không làm mới trang), vì màn chat tự hỏi lại định kỳ và giữ trạng thái
 * cuộn, ô soạn tin; chỉ thao tác ghi mới kiểm tra quyền và trả lỗi dạng thông báo.
 */
export async function chatConversations(
  search: string,
  unread: boolean,
): Promise<ActionResult<ChatConversationList>> {
  await requireAdmin();
  if (!z.string().max(100).safeParse(search).success) return { ok: false, message: INVALID };
  const token = await adminToken();
  try {
    return {
      ok: true,
      data: await adminApi.chatList(token, { search, ...(unread && { unread: "1" }) }),
    };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function chatOpenThread(
  id: string,
  orderId: number | null,
): Promise<ActionResult<ChatThread>> {
  await requireAdmin();
  if (
    !chatId.safeParse(id).success ||
    (orderId !== null && !numericId.safeParse(orderId).success)
  ) {
    return { ok: false, message: INVALID };
  }
  const token = await adminToken();
  try {
    return {
      ok: true,
      data: await adminApi.chatThread(token, id, orderId === null ? "general" : String(orderId)),
    };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function chatSendMessage(
  id: string,
  body: string,
  orderId: number | null,
): Promise<ActionResult<ChatMessage>> {
  await requireAdmin();
  const text = body.trim();
  if (
    !chatId.safeParse(id).success ||
    text.length < 1 ||
    text.length > 2000 ||
    (orderId !== null && !numericId.safeParse(orderId).success)
  ) {
    return { ok: false, message: INVALID };
  }
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.chatSend(token, id, text, orderId) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function chatSetStatus(
  id: string,
  status: "open" | "closed",
): Promise<ActionResult<unknown>> {
  await requireAdmin();
  if (!chatId.safeParse(id).success) return { ok: false, message: INVALID };
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.chatStatus(token, id, status) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Đọc phạm vi dữ liệu của nhân viên khi mở hộp thoại (danh sách chỉ có số cơ sở) */
export async function getStaffScope(id: string): Promise<ActionResult<StaffScope>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: INVALID };
  const token = await adminToken();
  try {
    return { ok: true, data: await adminApi.staffScope(token, id) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Gán cơ sở được xem và phạm vi đơn cho nhân viên (không chọn cơ sở nào là xem mọi cơ sở) */
export async function saveStaffScope(
  id: string,
  input: StaffScope,
): Promise<ActionResult<StaffScope>> {
  await requireAdmin();
  const body = z
    .object({
      courtIds: z.array(z.number().int().positive()).max(500),
      onlyOwnBookings: z.boolean(),
    })
    .safeParse(input);
  if (!z.string().uuid().safeParse(id).success || !body.success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.saveStaffScope(token, id, body.data));
}

/** Đánh dấu một lượt thuê dụng cụ đã trả hoặc báo mất */
export async function closeRental(
  id: number,
  mode: "return" | "lost",
): Promise<ActionResult<{ id: number; status: string }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success || !["return", "lost"].includes(mode)) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.closeRental(token, id, mode));
}

/** Tạm ngưng (hoặc mở lại) tài khoản nhân viên */
export async function suspendStaff(
  id: string,
  suspended: boolean,
): Promise<ActionResult<StaffUser>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.suspendStaff(token, id, suspended));
}

/** Xoá tài khoản nhân viên */
export async function removeStaff(id: string): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.removeStaff(token, id));
}

/** Gán vai trò cho nhân viên (thay toàn bộ vai trò hiện có) */
export async function setStaffRoles(id: string, roles: string[]): Promise<ActionResult<StaffUser>> {
  await requireAdmin();
  const ok =
    z.string().uuid().safeParse(id).success &&
    z.array(z.string().max(255)).safeParse(roles).success;
  if (!ok) return { ok: false, message: INVALID };
  return run((token) => adminApi.setStaffRoles(token, id, roles));
}

/** Xác nhận đã nhận tiền đơn mua gói: kích hoạt gói cho khách và báo khách */
export async function confirmPackageOrder(id: number): Promise<ActionResult<CourtPackageOrder>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.confirmPackageOrder(token, id));
}

/** Từ chối biên lai đơn mua gói kèm lý do: khách tải lại, đơn vẫn chờ */
export async function rejectPackageProof(
  id: number,
  reason: string,
): Promise<ActionResult<CourtPackageOrder>> {
  await requireAdmin();
  const text = z.string().trim().max(500).safeParse(reason);
  if (!text.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.rejectPackageProof(token, id, text.data));
}

/** Huỷ đơn mua gói chưa thanh toán */
export async function cancelPackageOrder(id: number): Promise<ActionResult<CourtPackageOrder>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.cancelPackageOrder(token, id));
}

const holdSlotInput = z.object({
  unitId: numericId,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(2880),
});

/**
 * Giữ chỗ tạm một ô khi admin chọn nó lúc tạo đơn: khách và admin khác thấy ô đang giữ ngay và không đặt trùng được. Không
 * làm tải lại trang (khác các action khác) vì chỉ là trạng thái tạm.
 */
export async function holdCourtSlot(
  courtId: number,
  slot: unknown,
): Promise<ActionResult<{ id: number }>> {
  const token = await adminToken();
  const body = holdSlotInput.safeParse(slot);
  if (!body.success || !numericId.safeParse(courtId).success) {
    return { ok: false, message: INVALID };
  }
  try {
    const held = await adminApi.holdCourtSlot(token, courtId, body.data);
    return { ok: true, data: { id: held.id } };
  } catch (error) {
    if (error instanceof BackendError) {
      return { ok: false, message: error.message, code: error.code };
    }
    throw error;
  }
}

/** Bỏ giữ chỗ tạm của chính mình khi bỏ chọn ô hoặc rời trang tạo đơn */
export async function releaseCourtHold(id: number): Promise<void> {
  const token = await adminToken();
  if (!numericId.safeParse(id).success) return;
  await adminApi.releaseCourtHold(token, id).catch(() => undefined);
}

const tierInput = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullish(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  sortOrder: z.number().int().min(0).max(1000),
  minSpending: z.number().int().min(0).max(100_000_000_000),
  welcomeCoupon: z.object({
    prefix: z.string().trim().max(20).nullish(),
    type: z.enum(["percentage", "fixed"]),
    value: z.number().int().min(0).max(100_000_000),
    days: z.number().int().min(0).max(3650),
    usageLimit: z.number().int().min(1).max(1000).nullable(),
  }),
  couponIds: z.array(z.number().int().positive()).max(50),
  isActive: z.boolean(),
});

const referralSettingsInput = z.object({
  enabled: z.boolean(),
  couponType: z.enum(["percentage", "fixed"]),
  refereeValue: z.number().int().min(1).max(100_000_000),
  referrerValue: z.number().int().min(1).max(100_000_000),
  maxDiscount: z.number().int().min(0).max(100_000_000).nullable(),
  minOrderValue: z.number().int().min(0).max(100_000_000).nullable(),
  validityDays: z.number().int().min(1).max(365),
});

/** Bật tắt chương trình giới thiệu bạn bè và đặt mức thưởng */
export async function saveReferralSettings(
  input: unknown,
): Promise<ActionResult<ReferralSettings>> {
  await requireAdmin();
  const body = referralSettingsInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.saveReferralSettings(token, body.data));
  if (result.ok) refresh();
  return result;
}

/** Tạo link thanh toán PayOS cho đơn để gửi khách (dùng lại link còn hạn cùng số tiền) */
export async function createCourtBookingPayos(
  id: number,
): Promise<ActionResult<CourtBookingPayosLink>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createCourtBookingPayos(token, id));
}

/** Thêm (id rỗng) hoặc sửa hạng thành viên */
export async function saveMembershipTier(
  id: number | null,
  input: unknown,
): Promise<ActionResult<MembershipTier>> {
  await requireAdmin();
  const body = tierInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  const result = await run((token) =>
    id === null
      ? adminApi.createMembershipTier(token, body.data)
      : adminApi.updateMembershipTier(token, id, body.data),
  );
  if (result.ok) refresh();
  return result;
}

export async function deleteMembershipTier(id: number): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.deleteMembershipTier(token, id));
  if (result.ok) refresh();
  return result;
}

/** Gán hạng thành viên cho khách (ghi nhật ký, phát mã của hạng) */
export async function assignCustomerTier(
  id: string,
  tierId: number,
): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!customerId.safeParse(id).success || !numericId.safeParse(tierId).success) {
    return { ok: false, message: INVALID };
  }
  const result = await run((token) => adminApi.assignCustomerTier(token, id, tierId));
  if (result.ok) refresh();
  return result;
}

/** Cộng (số dương) hoặc trừ (số âm) điểm thưởng của khách, kèm lý do */
export async function adjustCustomerPoints(
  id: string,
  input: unknown,
): Promise<ActionResult<{ balance: number }>> {
  await requireAdmin();
  const body = z
    .object({
      points: z.number().int().min(-1_000_000).max(1_000_000),
      note: z.string().trim().min(1).max(255),
    })
    .safeParse(input);
  if (!body.success || !customerId.safeParse(id).success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.adjustCustomerPoints(token, id, body.data));
  if (result.ok) refresh();
  return result;
}

const monthInput = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** Lập (hoặc tính lại) đối soát một tháng đã kết thúc; bỏ trống đối tác là mọi đối tác đã duyệt */
export async function generateSettlements(
  month: string,
  partnerId: string | null,
): Promise<ActionResult<{ created: number; skipped: { name: string; reason: string }[] }>> {
  await requireAdmin();
  const ok =
    monthInput.safeParse(month).success &&
    (partnerId === null || z.string().uuid().safeParse(partnerId).success);
  if (!ok) return { ok: false, message: INVALID };
  const result = await run(async (token) => {
    const done = await adminApi.generateSettlements(token, {
      month,
      ...(partnerId && { partnerId }),
    });
    return { created: done.created.length, skipped: done.skipped };
  });
  if (result.ok) refresh();
  return result;
}

/** Điều chỉnh tay (+/-) cho bảng chờ thu */
export async function adjustSettlement(
  id: number,
  amount: number,
  note: string,
): Promise<ActionResult<CourtSettlement>> {
  await requireAdmin();
  const ok =
    numericId.safeParse(id).success &&
    z.number().int().min(-10_000_000_000).max(10_000_000_000).safeParse(amount).success &&
    z.string().max(500).safeParse(note).success;
  if (!ok) return { ok: false, message: INVALID };
  const result = await run((token) =>
    adminApi.adjustSettlement(token, id, { amount, note: note.trim() || null }),
  );
  if (result.ok) refresh();
  return result;
}

/** Ghi nhận đã thu hoa hồng */
export async function paySettlement(
  id: number,
  method: string,
  reference: string,
): Promise<ActionResult<CourtSettlement>> {
  await requireAdmin();
  const parsed = z.enum(["transfer", "cash"]).safeParse(method);
  if (!numericId.safeParse(id).success || !parsed.success || reference.length > 100) {
    return { ok: false, message: INVALID };
  }
  const result = await run((token) =>
    adminApi.paySettlement(token, id, { method: parsed.data, reference: reference.trim() || null }),
  );
  if (result.ok) refresh();
  return result;
}

/** Đặt tỉ lệ hoa hồng trong hợp đồng của đối tác (vd 10 hoặc 10%; trống là 0) */
export async function setPartnerCommissionRate(
  id: string,
  rate: string,
): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success || !/^(\d{1,3}(\.\d{1,2})?%?)?$/.test(rate.trim())) {
    return { ok: false, message: "Tỉ lệ dạng 10 hoặc 10%." };
  }
  const result = await run((token) => adminApi.setPartnerRate(token, id, rate.trim()));
  if (result.ok) refresh();
  return result;
}

const planInput = z.object({
  slug: z.string().trim().max(50).nullish(),
  isHighlighted: z.boolean(),
  extraFeatures: z.array(z.string().trim().min(1).max(150)).max(20),
  landingAddonPrice: z.number().int().min(0).max(10_000_000_000).nullable(),
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullish(),
  priceVnd: z.number().int().min(0).max(10_000_000_000),
  periodMonths: z.number().int().min(1).max(12),
  trialMonths: z.number().int().min(0).max(24),
  periodDiscounts: z.record(z.string(), z.number().int().min(0).max(100)),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});

const matrixInput = z.object({
  plans: z
    .array(
      z.object({
        id: z.number().int().positive(),
        maxBranches: z.number().int().min(1).max(10000).nullable(),
        features: z.array(z.string().max(50)).max(50),
      }),
    )
    .max(200),
});

/** Lưu số chi nhánh tối đa và tính năng của nhiều gói cùng lúc (ma trận tính năng) */
export async function savePlanMatrix(input: unknown): Promise<ActionResult<PlanMatrix>> {
  await requireAdmin();
  const body = matrixInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.savePlanMatrix(token, body.data));
}

/** Thêm (id rỗng) hoặc sửa gói dịch vụ của đối tác */
export async function saveSubscriptionPlan(
  id: number | null,
  input: unknown,
): Promise<ActionResult<SubscriptionPlan>> {
  await requireAdmin();
  const body = planInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createSubscriptionPlan(token, body.data)
      : adminApi.updateSubscriptionPlan(token, id, body.data),
  );
}

export async function deleteSubscriptionPlan(id: number): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteSubscriptionPlan(token, id));
}

/** Duyệt đăng ký đối tác: trả mật khẩu tạm của tài khoản chủ, chỉ hiện một lần */
export async function approvePartnerSignup(
  id: string,
  planId: number | null,
  trialMonths: number | null,
): Promise<ActionResult<PartnerSignupApproved>> {
  await requireAdmin();
  const valid =
    z.string().uuid().safeParse(id).success &&
    (planId === null || numericId.safeParse(planId).success) &&
    (trialMonths === null ||
      (Number.isInteger(trialMonths) && trialMonths >= 0 && trialMonths <= 24));
  if (!valid) return { ok: false, message: INVALID };
  return run((token) => adminApi.approvePartnerSignup(token, id, { planId, trialMonths }));
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);
const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .transform((value) => value || null);
const partnerProfileInput = z.object({
  name: z.string().trim().min(2).max(255),
  representativeName: optionalText(255),
  representativePosition: optionalText(100),
  representativeDob: optionalDate,
  representativeIdNumber: optionalText(255),
  representativeIdIssuedAt: optionalDate,
  representativeIdIssuedPlace: optionalText(255),
  representativeIdFront: z.string().max(255).nullable(),
  representativeIdBack: z.string().max(255).nullable(),
  representativePhoneSecondary: optionalText(255),
  email: z.string().trim().max(255),
  legalName: optionalText(255),
  taxCode: optionalText(255),
  businessLicenseDate: optionalDate,
  businessLicenseIssuer: optionalText(255),
  address: optionalText(255),
  bankName: optionalText(255),
  bankBranch: optionalText(255),
  bankAccountNumber: optionalText(255),
  bankAccountHolder: optionalText(255),
  paymentMethodPreference: z.enum(["payos", "bank_transfer_sepay", "bank_transfer_manual", ""]),
  loyaltyDiscountEnabled: z.union([z.boolean(), z.literal("")]),
  loyaltyDiscountRate2ndOrder: z.union([z.number().min(0).max(100), z.literal("")]),
  loyaltyDiscountRate3rdPlus: z.union([z.number().min(0).max(100), z.literal("")]),
  isActive: z.boolean(),
});

const partnerCreateInput = z.object({
  name: z.string().trim().min(2).max(255),
  representativeName: z.string().trim().min(2).max(255),
  phone: z.string().trim().min(1).max(30),
  email: z.string().trim().max(255),
  address: z.string().trim().max(255),
});

/** Admin tạo thẳng một đối tác: duyệt luôn, trả mật khẩu tạm của tài khoản chủ một lần */
export async function createPartner(input: unknown): Promise<ActionResult<PartnerCreated>> {
  await requireAdmin();
  const body = partnerCreateInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) =>
    adminApi.createPartner(token, {
      ...body.data,
      partnerType: "court",
      email: body.data.email || undefined,
      address: body.data.address || undefined,
    }),
  );
}

/** Xoá đối tác (xoá mềm, chỉ khi chưa còn sân) */
export async function deletePartner(id: string): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deletePartner(token, id));
}

/** Sửa hồ sơ đối tác đã duyệt (đại diện, pháp lý, ngân hàng, hoạt động) */
export async function savePartnerProfile(
  id: string,
  input: unknown,
): Promise<ActionResult<PartnerProfile>> {
  await requireAdmin();
  const body = partnerProfileInput.safeParse(input);
  if (!z.string().uuid().safeParse(id).success || !body.success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.updatePartner(token, id, body.data));
}

/** Cấp lại mật khẩu tạm cho tài khoản chủ của đối tác; trả mật khẩu một lần */
export async function resetPartnerPassword(
  id: string,
): Promise<ActionResult<PartnerPasswordReset>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.resetPartnerPassword(token, id));
}

/** Lưu một nhóm cấu hình tích hợp; chỉ gửi các khoá đã sửa (khoá bí mật bỏ trống thì giữ nguyên) */
export async function saveIntegrationSettings(
  values: Record<string, string>,
): Promise<ActionResult<IntegrationGroup[]>> {
  await requireAdmin();
  const body = z.record(z.string().max(100), z.string().max(8000)).safeParse(values);
  if (!body.success) return { ok: false, message: INVALID };
  const result = await run((token) => adminApi.saveIntegrationSettings(token, body.data));
  // Thương hiệu, SEO, mã theo dõi hiện trên website: làm mới ngay thay vì chờ hết hạn cache
  if (result.ok) updateTag("site-config");
  return result;
}

/** Gửi thư thử bằng cấu hình SMTP đang lưu để kiểm tra */
export async function sendTestEmail(to: string): Promise<ActionResult<{ ok: true; to: string }>> {
  await requireAdmin();
  const body = z.string().trim().email().max(255).safeParse(to);
  if (!body.success) return { ok: false, message: "Email chưa đúng." };
  return run((token) => adminApi.testEmail(token, body.data));
}

const bannerInput = z.object({
  title: z.string().trim().max(255),
  description: z.string().trim().max(2000),
  url: z.string().trim().max(500),
  imageId: numericId,
  sortOrder: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
});
const popupInput = z.object({
  url: z.string().trim().max(500),
  imageId: numericId,
  sortOrder: z.number().int().min(0).max(100000),
});

/** Thêm (id rỗng) hoặc sửa banner; ảnh chọn từ thư viện */
export async function saveBanner(
  id: number | null,
  input: unknown,
): Promise<ActionResult<AppBanner>> {
  await requireAdmin();
  const body = bannerInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.saveBanner(token, id, body.data), BANNER_TAGS);
}

export async function deleteBanner(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteBanner(token, id), BANNER_TAGS);
}

/** Thêm (id rỗng) hoặc sửa ảnh popup */
export async function savePopup(
  id: number | null,
  input: unknown,
): Promise<ActionResult<AppPopup>> {
  await requireAdmin();
  const body = popupInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.savePopup(token, id, body.data), POPUP_TAGS);
}

export async function deletePopup(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deletePopup(token, id), POPUP_TAGS);
}

const listFields = {
  title: z.string().trim().max(255),
  subtitle: z.string().trim().max(255),
  layout: z.enum(["horizontal_scroll", "grid", "list"]),
  showArrow: z.boolean(),
  viewAllUrl: z.string().trim().max(255),
  limit: z.number().int().min(1).max(30),
};
const appPageInput = z.object({
  slug: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000),
  isActive: z.boolean(),
  blocks: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("banner"), bannerIds: z.array(numericId).max(20) }),
        z.object({
          type: z.literal("court_list"),
          ...listFields,
          source: z.enum(["fixed", "featured", "by_region"]),
          courtIds: z.array(numericId).max(30),
        }),
        z.object({ type: z.literal("promotion_list"), ...listFields }),
      ]),
    )
    .max(30),
});

/** Thêm (id rỗng) hoặc sửa trang app: các khối banner, danh sách sân, khuyến mãi */
export async function saveAppPage(
  id: number | null,
  input: unknown,
): Promise<ActionResult<AppPage>> {
  await requireAdmin();
  const body = appPageInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.saveAppPage(token, id, body.data), APP_PAGE_TAGS);
}

export async function deleteAppPage(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteAppPage(token, id), APP_PAGE_TAGS);
}

const uuid = z.string().uuid();

export async function listPartnerDocuments(id: string): Promise<ActionResult<PartnerDocument[]>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.partnerDocuments(token, id));
}

/** Gắn tệp đã tải lên (qua `/api/admin/invoice`) vào hồ sơ đối tác */
export async function addPartnerDocument(
  id: string,
  input: { kind: string; name: string; path: string },
): Promise<ActionResult<PartnerDocument>> {
  await requireAdmin();
  const body = z
    .object({
      kind: z.enum(["bank_card", "verification", "contract"]),
      name: z.string().trim().min(1).max(255),
      path: z.string().trim().min(1).max(255),
    })
    .safeParse(input);
  if (!uuid.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.addPartnerDocument(token, id, body.data));
}

export async function removePartnerDocument(
  id: string,
  documentId: number,
): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success || !numericId.safeParse(documentId).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.removePartnerDocument(token, id, documentId));
}

export async function loadPartnerHistory(id: string): Promise<ActionResult<PartnerHistory>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.partnerHistory(token, id));
}

export async function loadPartnerPayosAdmin(id: string): Promise<ActionResult<PartnerPayosAdmin>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.partnerPayos(token, id));
}

/** Lưu khoá PayOS riêng của đối tác; để trống một khoá thì giữ khoá cũ */
export async function savePartnerPayosAdmin(
  id: string,
  input: { clientId?: string; apiKey?: string; checksumKey?: string; isActive: boolean },
): Promise<ActionResult<PartnerPayosAdmin>> {
  await requireAdmin();
  const body = z
    .object({
      clientId: z.string().trim().max(255).optional(),
      apiKey: z.string().trim().max(255).optional(),
      checksumKey: z.string().trim().max(255).optional(),
      isActive: z.boolean(),
    })
    .safeParse(input);
  if (!uuid.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.savePartnerPayos(token, id, body.data));
}

export async function removePartnerPayosAdmin(
  id: string,
): Promise<ActionResult<PartnerPayosAdmin>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.removePartnerPayos(token, id));
}

export async function listPartnerUsers(id: string): Promise<ActionResult<PartnerUser[]>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.partnerUsers(token, id));
}

/** Thêm nhân viên đối tác; trả mật khẩu tạm một lần */
export async function addPartnerUser(
  id: string,
  input: { fullName: string; phone: string; email: string },
): Promise<ActionResult<PartnerPasswordReset>> {
  await requireAdmin();
  const body = z
    .object({
      fullName: z.string().trim().min(2).max(255),
      phone: z.string().trim().min(1).max(30),
      email: z.string().trim().max(255),
    })
    .safeParse(input);
  if (!uuid.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.addPartnerUser(token, id, body.data));
}

export async function resetPartnerUserPassword(
  id: string,
  userId: string,
): Promise<ActionResult<PartnerPasswordReset>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success || !uuid.safeParse(userId).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.resetPartnerUserPassword(token, id, userId));
}

export async function removePartnerUser(
  id: string,
  userId: string,
): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success || !uuid.safeParse(userId).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.removePartnerUser(token, id, userId));
}

const contractTerms = z.object({
  contractCode: z.string().trim().max(255),
  contractType: z.string().trim().max(20),
  contractStatus: z.enum(["draft", "active", "expired", "terminated"]),
  signedAt: z.string().trim(),
  expiresAt: z.string().trim(),
  commissionRate: z.string().trim().max(255),
  paymentCycle: z.enum(["weekly", "biweekly", "monthly"]),
  cancellationPolicy: z.string().trim().max(5000),
});

export async function getPartnerContract(id: string): Promise<ActionResult<PartnerContract>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.partnerContract(token, id));
}

export async function savePartnerContractTerms(
  id: string,
  input: unknown,
): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  const body = contractTerms.safeParse(input);
  if (!uuid.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.savePartnerContractTerms(token, id, body.data));
}

const contractActions = {
  version: z.object({
    versionLabel: z.string().trim().min(1).max(255),
    kind: z.enum(["contract", "appendix", "renewal", "termination"]),
    changeNote: z.string().trim().max(2000),
    content: z.string().trim().min(20).max(200_000),
  }),
  renew: z.object({ months: z.number().int().min(1).max(120), note: z.string().trim().max(2000) }),
  terminate: z.object({ reason: z.string().trim().min(1).max(2000) }),
  share: z.object({
    expiresInDays: z.number().int().min(1).max(365).nullable(),
    password: z.string().max(100),
    maxDownloads: z.number().int().min(1).max(10000).nullable(),
  }),
} as const;

/** Tạo phiên bản, gia hạn, chấm dứt hoặc tạo đường dẫn chia sẻ của hợp đồng */
export async function runContractAction(
  id: string,
  action:
    | { type: "version"; input: unknown }
    | { type: "renew"; input: unknown }
    | { type: "terminate"; input: unknown }
    | { type: "share"; versionId: number; input: unknown }
    | { type: "platformSign"; versionId: number },
): Promise<ActionResult<unknown>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  if (action.type === "platformSign") {
    if (!numericId.safeParse(action.versionId).success) return { ok: false, message: INVALID };
    return run((token) =>
      adminApi.partnerContractAction(token, id, `versions/${action.versionId}/platform-sign`, {}),
    );
  }
  const schema = contractActions[action.type];
  const body = schema.safeParse(action.input);
  if (!body.success) return { ok: false, message: INVALID };
  if (action.type === "share") {
    if (!numericId.safeParse(action.versionId).success) return { ok: false, message: INVALID };
    return run((token) =>
      adminApi.partnerContractAction(
        token,
        id,
        `versions/${action.versionId}/share-links`,
        body.data,
      ),
    );
  }
  const path = action.type === "version" ? "versions" : action.type;
  return run((token) => adminApi.partnerContractAction(token, id, path, body.data));
}

export async function revokeContractShare(
  id: string,
  linkId: number,
): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success || !numericId.safeParse(linkId).success) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.revokeContractShare(token, id, linkId));
}

const escrowSettings = z.object({
  minAmount: z.number().int().min(0).max(10_000_000_000).nullable(),
  enforcedFrom: z.string().datetime({ offset: true }).nullable(),
  topupDueAt: z.string().datetime({ offset: true }).nullable(),
});
const escrowMoney = z.number().int().min(1).max(10_000_000_000);
const escrowActions = {
  deposit: z.object({ amount: escrowMoney, bankReference: z.string().trim().max(255) }),
  adjust: z.object({
    amount: z.number().int().min(-10_000_000_000).max(10_000_000_000),
    reason: z.string().trim().min(1).max(500),
  }),
  deduction: z.object({
    type: z.enum(["damage", "penalty", "refund_advance", "other"]),
    amount: escrowMoney,
    reason: z.string().trim().min(1).max(2000),
    orderCode: z.string().trim().max(255),
    isUrgent: z.boolean(),
    respondHours: z.number().int().min(0).max(720),
  }),
  dispute: z.object({ reason: z.string().trim().min(1).max(2000) }),
  apply: z.object({ force: z.boolean() }),
  resolve: z.object({
    resolution: z.enum(["upheld", "reduced", "waived"]),
    finalAmount: z.number().int().min(1).max(10_000_000_000).nullable(),
    note: z.string().trim().max(2000),
  }),
  reverse: z.object({ reason: z.string().trim().min(1).max(500) }),
} as const;

export async function getEscrow(id: string): Promise<ActionResult<EscrowDetail>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.escrowDetail(token, id));
}

export async function saveEscrowSettings(
  id: string,
  input: unknown,
): Promise<ActionResult<EscrowDetail>> {
  await requireAdmin();
  const body = escrowSettings.safeParse(input);
  if (!uuid.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.escrowCall(token, id, "settings", "PUT", body.data));
}

/** Nạp, điều chỉnh, lập và xử lý khoản trừ, chấm dứt hoặc mở lại ký quỹ của đối tác */
export async function escrowAction(
  id: string,
  action:
    | { type: "deposit" | "adjust" | "deduction"; input: unknown }
    | {
        type: "dispute" | "apply" | "resolve" | "reverse";
        deductionId: number;
        input: unknown;
      }
    | { type: "cancel"; deductionId: number }
    | { type: "terminate" | "reopen" },
): Promise<ActionResult<EscrowDetail>> {
  await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, message: INVALID };
  if (action.type === "terminate" || action.type === "reopen") {
    return run((token) => adminApi.escrowCall(token, id, action.type, "POST", {}));
  }
  if (action.type === "deposit" || action.type === "adjust" || action.type === "deduction") {
    const body = escrowActions[action.type].safeParse(action.input);
    if (!body.success) return { ok: false, message: INVALID };
    const path = { deposit: "deposits", adjust: "adjustments", deduction: "deductions" }[
      action.type
    ];
    return run((token) => adminApi.escrowCall(token, id, path, "POST", body.data));
  }
  if (!("deductionId" in action) || !numericId.safeParse(action.deductionId).success) {
    return { ok: false, message: INVALID };
  }
  const target = `deductions/${action.deductionId}`;
  if (!("input" in action)) {
    return run((token) => adminApi.escrowCall(token, id, target, "DELETE"));
  }
  const kind = action.type as keyof typeof escrowActions;
  const body = escrowActions[kind].safeParse(action.input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.escrowCall(token, id, `${target}/${kind}`, "POST", body.data));
}

export async function createRefundClaim(input: unknown): Promise<ActionResult<RefundClaim>> {
  await requireAdmin();
  const body = z
    .object({
      orderCode: z.string().trim().min(1).max(255),
      amount: escrowMoney,
      reason: z.string().trim().min(1).max(2000),
      dueDays: z.number().int().min(1).max(60),
    })
    .safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createRefundClaim(token, body.data));
}

export async function resolveRefundClaim(
  id: number,
  input: unknown,
): Promise<ActionResult<RefundClaim>> {
  await requireAdmin();
  const body = z
    .object({
      method: z.enum(["transfer", "cash", "escrow"]),
      amount: escrowMoney,
      note: z.string().trim().max(500),
    })
    .safeParse(input);
  if (!numericId.safeParse(id).success || !body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.resolveRefundClaim(token, id, body.data));
}

export async function cancelRefundClaim(id: number): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.cancelRefundClaim(token, id));
}

export async function rejectPartnerSignup(
  id: string,
  reason: string,
): Promise<ActionResult<{ ok: true }>> {
  await requireAdmin();
  if (!z.string().uuid().safeParse(id).success || !reason.trim()) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.rejectPartnerSignup(token, id, reason.trim()));
}

/** Xác nhận đã nhận tiền phí gói (yêu cầu chưa có phí, hoặc tiền về nhưng chưa khớp tự động) */
export async function confirmSubscriptionPayment(
  id: number,
  amount: number,
  reference: string,
): Promise<ActionResult<SubscriptionPayment>> {
  await requireAdmin();
  const ref = reference.trim();
  if (
    !numericId.safeParse(id).success ||
    !numericId.safeParse(amount).success ||
    ref.length === 0 ||
    ref.length > 120
  ) {
    return { ok: false, message: INVALID };
  }
  return run((token) => adminApi.confirmSubscriptionPayment(token, id, amount, ref));
}

/** Kiểm duyệt bình luận: ẩn, ghim, trả lời, xoá bình luận hoặc phản hồi */
export async function commentAction(
  input:
    | { op: "patch"; id: number; isVisible?: boolean; isPinned?: boolean }
    | { op: "reply"; id: number; text: string }
    | { op: "delete"; id: number }
    | { op: "deleteReply"; id: number },
): Promise<ActionResult<unknown>> {
  await requireAdmin();
  if (!numericId.safeParse(input.id).success) return { ok: false, message: INVALID };
  switch (input.op) {
    case "patch":
      return run((token) =>
        adminApi.cmsSend(token, `comments/${input.id}`, "PUT", {
          ...(input.isVisible !== undefined && { isVisible: input.isVisible === true }),
          ...(input.isPinned !== undefined && { isPinned: input.isPinned === true }),
        }),
      );
    case "reply": {
      const text = z.string().trim().min(1).max(2000).safeParse(input.text);
      if (!text.success) return { ok: false, message: INVALID };
      return run((token) =>
        adminApi.cmsSend(token, `comments/${input.id}/replies`, "POST", { text: text.data }),
      );
    }
    case "delete":
      return run((token) => adminApi.cmsSend(token, `comments/${input.id}`, "DELETE"));
    case "deleteReply":
      return run((token) => adminApi.cmsSend(token, `comments/replies/${input.id}`, "DELETE"));
  }
}

const provinceInput = z.object({
  name: z.string().trim().min(1).max(255),
  image: z.string().trim().max(255).nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  phoneCode: z.number().int().min(0).max(9999).nullable(),
});

/** Sửa tên, ảnh, toạ độ, mã vùng của tỉnh thành */
export async function saveProvince(id: number, input: unknown): Promise<ActionResult<unknown>> {
  await requireAdmin();
  const body = provinceInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.cmsSend(token, `provinces/${id}`, "PUT", body.data), AREA_TAGS);
}
