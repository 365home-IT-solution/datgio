"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { normalizePhone } from "@/lib/phone";
import {
  accountApi,
  type MyCoupon,
  type MyPackage,
  type PackageOrder,
  type PlanOnSale,
} from "@/services/backend/account";
import { getPublicPromotions } from "@/services/backend/catalog";
import { BackendError } from "@/services/backend/client";
import {
  courtBookingApi,
  type CourtAvailability,
  type OrderQuote,
  type CreatedBooking,
  type GuestOrder,
  type PayosLink,
  type PaymentStatus,
  type TransferInfo,
} from "@/services/backend/court-booking-public";

/** Kết quả của action: lỗi nghiệp vụ trả `message` tiếng Việt để hiện ngay, không ném ra ngoài */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ.");
const slot = z.object({
  unitId: z.number().int().positive(),
  date,
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(2880),
});
const courtId = z.number().int().positive();
/** Dịch vụ của sân khách chọn lúc đặt */
const serviceLines = z
  .array(
    z.object({
      serviceId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(100),
    }),
  )
  .max(20);

async function run<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Lưới giờ trống của các sân chơi trong một ngày (công khai) */
export async function loadAvailability(
  court: number,
  day: string,
): Promise<ActionResult<CourtAvailability>> {
  return run(() => courtBookingApi.availability(courtId.parse(court), date.parse(day)));
}

/** Giá của từng khung giờ đang chọn, cùng thứ tự đầu vào */
export async function quoteSlots(court: number, slots: unknown): Promise<ActionResult<number[]>> {
  return run(async () => {
    const id = courtId.parse(court);
    const list = z.array(slot).max(20).parse(slots);
    const quotes = await Promise.all(list.map((item) => courtBookingApi.quote(id, item)));
    return quotes.map((quote) => quote.price);
  });
}

const createInput = z.object({
  courtId,
  slots: z.array(slot).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
  name: z.string().trim().min(2, "Nhập họ tên.").max(255),
  phone: z.string().trim(),
  email: z.string().trim().max(255).optional(),
  note: z.string().trim().max(1000).optional(),
  couponCodes: z.array(z.string().trim().min(1).max(50)).max(5).optional(),
  customerPackageId: z.number().int().positive().optional(),
  coachId: z.number().int().positive().optional(),
  services: serviceLines.optional(),
});

/**
 * Tạo đơn đặt sân: khách đã đăng nhập thì đơn gắn tài khoản (xem được ở /tai-khoan/), chưa đăng nhập thì đặt như
 * khách vãng lai bằng họ tên và số điện thoại. Backend giữ chỗ 60 phút, chưa thanh toán thì đơn tự huỷ.
 */
export async function createCourtBooking(input: unknown): Promise<ActionResult<CreatedBooking>> {
  return run(async () => {
    const data = createInput.parse(input);
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) {
        return courtBookingApi.createCustomer(
          token,
          {
            courtId: data.courtId,
            slots: data.slots,
            note: data.note || undefined,
            couponCodes: data.couponCodes,
            customerPackageId: data.customerPackageId,
            coachId: data.coachId,
            services: data.services,
          },
          forwardedFor,
        );
      }
    }
    const phone = normalizePhone(data.phone);
    if (!phone)
      throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    return courtBookingApi.createGuest(
      {
        courtId: data.courtId,
        slots: data.slots,
        buyer: { name: data.name, phone, email: data.email || null },
        note: data.note || undefined,
        couponCodes: data.couponCodes,
        coachId: data.coachId,
        services: data.services,
        customerPackageId: data.customerPackageId,
      },
      forwardedFor,
    );
  });
}

/** Báo giá cả đơn trước khi đặt: khuyến mãi, giảm nhiều khung hoặc cả ngày và mã giảm giá đã nhập */
export async function quoteOrder(
  court: number,
  slots: unknown,
  couponCodes: string[],
  customerPackageId?: number,
  coachId?: number,
  services?: { serviceId: number; quantity: number }[],
  /** Số điện thoại khách vãng lai (đủ 10 số): để báo giá có giảm giá khách quen */
  buyerPhone?: string,
): Promise<ActionResult<OrderQuote>> {
  return run(async () => {
    const data = z
      .object({
        court: courtId,
        slots: z.array(slot).min(1).max(20),
        codes: z.array(z.string().trim().min(1).max(50)).max(5),
      })
      .parse({ court, slots, codes: couponCodes });
    const packageId = z.number().int().positive().optional().parse(customerPackageId);
    const coach = z.number().int().positive().optional().parse(coachId);
    const picked = serviceLines.parse(services ?? []);
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    return courtBookingApi.quoteOrder(
      {
        courtId: data.court,
        slots: data.slots,
        couponCodes: data.codes,
        ...(packageId && (token || (buyerPhone && /^\d{10}$/.test(buyerPhone)))
          ? { customerPackageId: packageId }
          : {}),
        ...(coach ? { coachId: coach } : {}),
        ...(picked.length > 0 ? { services: picked } : {}),
        ...(!token && buyerPhone && /^\d{10}$/.test(buyerPhone) ? { phone: buyerPhone } : {}),
      },
      token,
    );
  });
}

/** Gói đang bán của một sân (khách xem và mua ngay trên trang sân) */
export async function loadPackagePlans(court: number): Promise<ActionResult<PlanOnSale[]>> {
  return run(async () => (await courtBookingApi.packagePlans(courtId.parse(court))).items);
}

/** Gói còn dùng được của một số điện thoại ở sân này (khách vãng lai, như 365sport nhận gói theo số điện thoại) */
export async function loadGuestPackages(
  court: number,
  phone: string,
): Promise<ActionResult<MyPackage[]>> {
  return run(async () => {
    const normalized = normalizePhone(phone);
    if (!normalized) return [];
    return (await courtBookingApi.guestPackages(courtId.parse(court), normalized)).items;
  });
}

/** Mua gói nhiều buổi bằng QR: khách đăng nhập dùng tài khoản, khách vãng lai nhập họ tên và số điện thoại */
export async function buyPackageOrder(input: unknown): Promise<ActionResult<PackageOrder>> {
  return run(async () => {
    const data = z
      .object({
        planId: z.number().int().positive(),
        name: z.string().trim().max(255).optional(),
        phone: z.string().trim().max(20).optional(),
      })
      .parse(input);
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (token) return accountApi.buyPackage(token, data.planId, forwardedFor);
    const phone = normalizePhone(data.phone ?? "");
    if (!data.name || data.name.length < 2) {
      throw new BackendError(400, "buyer_required", "Nhập họ tên.");
    }
    if (!phone) {
      throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    }
    return courtBookingApi.guestBuyPackage(data.planId, { name: data.name, phone }, forwardedFor);
  });
}

/** Trạng thái đơn mua gói (khách vãng lai kèm số điện thoại), để hộp mua gói tự cập nhật khi tiền về */
export async function loadPackageOrderStatus(
  orderCode: string,
  phone: string,
): Promise<ActionResult<PackageOrder>> {
  return run(async () => {
    const code = z.string().min(1).max(20).parse(orderCode);
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (token) return accountApi.packageOrder(token, code);
    const normalized = normalizePhone(phone);
    if (!normalized) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    return courtBookingApi.guestPackageOrder(code, normalized);
  });
}

/** Tải ảnh biên lai cho đơn mua gói */
export async function uploadPackageOrderProof(
  formData: FormData,
): Promise<ActionResult<PackageOrder>> {
  return run(async () => {
    const code = z.string().min(1).max(20).parse(formData.get("code"));
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new BackendError(400, "file_required", "Vui lòng chọn ảnh biên lai.");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new BackendError(413, "file_too_large", "Ảnh quá lớn, tối đa 8 MB.");
    }
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (token) return accountApi.uploadPackageProof(token, code, file);
    const phone = normalizePhone(String(formData.get("phone") ?? ""));
    if (!phone) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    return courtBookingApi.guestUploadPackageProof(code, phone, file);
  });
}

/** Gói nhiều buổi còn dùng được của khách đang đăng nhập cho sân này (rỗng nếu chưa đăng nhập) */
export async function loadUsablePackages(court: number): Promise<ActionResult<MyPackage[]>> {
  return run(async () => {
    const id = courtId.parse(court);
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (!token) return [];
    const { items } = await accountApi.packages(token);
    return items.filter((item) => item.courtId === id && item.valid && item.sessionsRemaining > 0);
  });
}

/** Trạng thái đơn vừa tạo, để màn hình xác nhận tự cập nhật khi đơn được thanh toán hoặc hết hạn */
export async function loadBookingStatus(
  code: string,
  phone: string,
): Promise<ActionResult<PaymentStatus>> {
  return run(async () => {
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) return courtBookingApi.customerStatus(token, z.string().min(1).parse(code));
    }
    return courtBookingApi.guestStatus(
      z.string().min(1).parse(code),
      z.string().min(1).parse(phone),
    );
  });
}

/** Tra cứu các đơn của khách vãng lai theo số điện thoại (mới nhất trước, tối đa 50) */
export async function lookupGuestBookings(phoneInput: string): Promise<ActionResult<GuestOrder[]>> {
  return run(async () => {
    const phone = normalizePhone(String(phoneInput ?? ""));
    if (!phone) {
      throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    }
    const forwardedFor = (await headers()).get("x-forwarded-for");
    return (await courtBookingApi.guestList(phone, forwardedFor)).items;
  });
}

/** Dịch vụ của sân để khách chọn đặt thêm vào đơn đã thanh toán */
export async function loadCourtServices(
  slug: string,
): Promise<ActionResult<{ id: number; name: string; unit: string | null; price: number }[]>> {
  return run(() => courtBookingApi.courtServices(z.string().min(1).max(200).parse(slug)));
}

/** Khách vãng lai đặt thêm dịch vụ vào đơn đã thanh toán; trả số còn phải chuyển để hiện QR */
export async function addGuestExtra(
  code: string,
  phoneInput: string,
  services: { serviceId: number; quantity: number }[],
  slots: unknown = [],
): Promise<ActionResult<{ diff: number }>> {
  return run(async () => {
    const phone = normalizePhone(String(phoneInput ?? ""));
    if (!phone) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    const slotList = z.array(slot).max(20).parse(slots);
    const list = z
      .array(
        z.object({
          serviceId: z.number().int().positive(),
          quantity: z.number().int().min(1).max(100),
        }),
      )
      .max(20)
      .parse(services);
    if (list.length === 0 && slotList.length === 0) {
      throw new BackendError(400, "extra_empty", "Chọn dịch vụ hoặc khung giờ muốn đặt thêm.");
    }
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const result = await courtBookingApi.guestExtra(
      z.string().min(1).max(40).parse(code),
      phone,
      list,
      slotList,
      forwardedFor,
    );
    return { diff: result.diff };
  });
}

/** Tạo lại QR cho khoản phát sinh khi QR cũ hết hạn */
export async function renewGuestExtraQr(
  code: string,
  phoneInput: string,
): Promise<ActionResult<{ diff: number }>> {
  return run(async () => {
    const phone = normalizePhone(String(phoneInput ?? ""));
    if (!phone) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    const result = await courtBookingApi.guestExtraQr(z.string().min(1).max(40).parse(code), phone);
    return { diff: result.diff };
  });
}

/** Thông tin chuyển khoản VietQR của đơn chờ thanh toán; `null` khi không cần hoặc chưa cấu hình tài khoản nhận tiền */
export async function loadTransfer(
  code: string,
  phone: string,
): Promise<ActionResult<TransferInfo | null>> {
  return run(async () => {
    const orderCode = z.string().min(1).max(40).parse(code);
    // Không có số điện thoại: trang xem đơn công khai theo mã đơn
    if (!phone) return courtBookingApi.transferByCode(orderCode);
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) return courtBookingApi.customerTransfer(token, orderCode);
    }
    return courtBookingApi.guestTransfer(orderCode, z.string().min(1).max(20).parse(phone));
  });
}

/** Tạo link thanh toán PayOS cho đơn chờ thanh toán (khách đăng nhập hoặc vãng lai); trả về link để chuyển khách tới */
export async function createPayosLink(
  code: string,
  phone: string,
): Promise<ActionResult<PayosLink>> {
  return run(async () => {
    const orderCode = z.string().min(1).max(40).parse(code);
    if (!phone) return courtBookingApi.payosByCode(orderCode);
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) return courtBookingApi.customerPayos(token, orderCode);
    }
    return courtBookingApi.guestPayos(orderCode, z.string().min(1).max(20).parse(phone));
  });
}

/** Đăng ký "báo khi có chỗ trống" cho một khung giờ đã kín; chỉ khách đã đăng nhập */
export async function registerWaitlist(
  unitId: number,
  day: string,
  timeSlotId: number,
): Promise<ActionResult<{ message: string }>> {
  return run(async () => {
    const data = z
      .object({
        unitId: z.number().int().positive(),
        day: date,
        timeSlotId: z.number().int().positive(),
      })
      .parse({ unitId, day, timeSlotId });
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (!token) {
      throw new BackendError(401, "login_required", "Đăng nhập để đăng ký báo khi có chỗ trống.");
    }
    const result = await courtBookingApi.registerWaitlist(token, {
      unitId: data.unitId,
      date: data.day,
      timeSlotId: data.timeSlotId,
    });
    return { message: result.message };
  });
}

/** Tải ảnh biên lai chuyển khoản cho đơn chờ thanh toán (khách đăng nhập hoặc vãng lai kèm số điện thoại) */
export async function uploadPaymentProof(
  formData: FormData,
): Promise<ActionResult<{ status: string }>> {
  return run(async () => {
    const code = z.string().min(1).max(40).parse(formData.get("code"));
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new BackendError(400, "file_required", "Vui lòng chọn ảnh biên lai.");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new BackendError(413, "file_too_large", "Ảnh quá lớn, tối đa 8 MB.");
    }
    if (formData.get("phone") === "") {
      const result = await courtBookingApi.uploadProof(code, file, { byCode: true });
      return { status: result.bankTransferStatus };
    }
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) {
        const result = await courtBookingApi.uploadProof(code, file, { accessToken: token });
        return { status: result.bankTransferStatus };
      }
    }
    const phone = normalizePhone(String(formData.get("phone") ?? ""));
    if (!phone) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    const result = await courtBookingApi.uploadProof(code, file, { phone });
    return { status: result.bankTransferStatus };
  });
}

/** Mã khuyến mãi công khai đang chạy áp dụng được cho sân này (khách chưa đăng nhập cũng thấy) */
export async function loadPublicCoupons(court: number): Promise<ActionResult<MyCoupon[]>> {
  return run(async () => {
    const id = courtId.parse(court);
    const promotions = await getPublicPromotions();
    return promotions
      .filter((item) => item.courtId === null || item.courtId === id)
      .map((item) => ({
        id: item.id,
        code: item.code,
        name: item.name,
        description: item.description,
        type: item.type,
        value: item.value,
        applyType: item.courtId === null ? "all" : "court",
        courtId: item.courtId,
        minOrderValue: item.minOrderValue,
        maxDiscount: item.maxDiscount,
        usageRemaining: null,
        endAt: item.endAt,
      }));
  });
}

/** Mã giảm giá còn dùng được của khách đang đăng nhập áp dụng được cho sân này (rỗng nếu chưa đăng nhập) */
export async function loadMyCoupons(court: number): Promise<ActionResult<MyCoupon[]>> {
  return run(async () => {
    const id = courtId.parse(court);
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (!token) return [];
    const { items } = await accountApi.coupons(token);
    return items.filter((item) => item.applyType === "all" || item.courtId === id);
  });
}

/** Trạng thái đơn sau khi quay về từ PayOS (theo mã giao dịch PayOS gắn trên địa chỉ quay về) */
export async function loadPayosResult(
  orderCode: string,
): Promise<
  ActionResult<{ code: string; status: PaymentStatus["status"]; paid: number; total: number }>
> {
  return run(() =>
    courtBookingApi.payosReturn(
      z
        .string()
        .regex(/^\d{6,20}$/)
        .parse(orderCode),
    ),
  );
}
