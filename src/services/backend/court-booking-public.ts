import "server-only";
import type { CourtBooking } from "@/types/admin";
import { env } from "@/config/env";
import { BackendError, backendFetch } from "./client";
import type { MyPackage, PackageOrder, PlanOnSale } from "./account";

/** Một ô 30 phút của lưới giờ (API công khai `GET /courts/:id/availability`) */
export type AvailabilityCell = {
  start: number;
  end: number;
  /** Mã khung giờ của sân chơi */
  timeSlotId: number;
  /** Giá cả khung giờ */
  price: number | null;
  /** Khuyến mãi đang áp cho khung (0 là không giảm); tiền phải trả = price - discount */
  discount?: number;
  label: string | null;
  state: "free" | "booked" | "held" | "blocked" | "past";
};

export type CourtAvailability = {
  court: { id: number; name: string };
  date: string;
  units: { id: number; name: string; cells: AvailabilityCell[] }[];
};

export type SlotRequest = { unitId: number; date: string; startMinute: number; endMinute: number };

export type BuyerInfo = { name: string; phone: string; email?: string | null };

/** Đơn vừa tạo, gọn cho màn hình xác nhận (đơn khách vãng lai và đơn khách đã đăng nhập) */
export type CreatedBooking = {
  code: string;
  status: CourtBooking["status"];
  total: number;
  paid: number;
  /** Hạn thanh toán của đơn chờ; quá hạn thì đơn tự huỷ */
  dueBy: string | null;
};

type GuestBooking = {
  code: string;
  status: CourtBooking["status"];
  payment: { total: number; paid: number; dueBy: string | null };
};

/** Đơn của khách vãng lai khi tra cứu (API `GET /guest/court-bookings?phone=`) */
export type GuestOrder = {
  code: string;
  status: CourtBooking["status"];
  court: { id: number; name: string; slug: string };
  slots: { id: number; unitName: string; date: string; startMinute: number; endMinute: number }[];
  payment: {
    state: "unpaid" | "partial" | "deposit_paid" | "paid" | "cancelled";
    total: number;
    paid: number;
    remaining: number;
    dueBy: string | null;
  };
};

/** Đơn xem công khai theo mã (API `GET /guest/court-bookings/by-code/:code`) */
export type PublicOrder = GuestOrder & {
  buyer: { name: string; phone: string };
  bankTransferStatus: "pending" | "rejected" | "approved" | null;
};

/** Link thanh toán PayOS của đơn (API `POST .../payos`) */
export type PayosLink = {
  orderCode: number;
  amount: number;
  checkoutUrl: string;
  qrCode: string | null;
  expiresAt: string | null;
};

/** Thông tin chuyển khoản VietQR của đơn chờ thanh toán (API `GET .../transfer`) */
export type TransferInfo = {
  bankName: string | null;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  /** Số tiền còn phải chuyển */
  amount: number;
  /** Nội dung chuyển khoản (mã đơn) */
  content: string;
  /** Rỗng khi sân chỉ nhận qua PayOS (chưa có tài khoản ngân hàng) */
  qrUrl: string;
  dueBy: string | null;
  /** Sân có bật thanh toán PayOS */
  payos?: boolean;
  /** Cách thu tiền hiệu lực của sân: khách chỉ thấy đúng cách này */
  method?: "payos" | "bank_transfer";
  /** Tài khoản dự phòng khi sân thu bằng PayOS mà PayOS lỗi */
  fallback?: {
    bankName: string | null;
    accountNumber: string;
    accountHolder: string;
    qrUrl: string;
  } | null;
  /** Biên lai chuyển khoản: null chưa có, pending chờ duyệt, rejected bị từ chối, approved đã duyệt */
  proofStatus: "pending" | "rejected" | "approved" | null;
};

export type PaymentStatus = {
  code: string;
  status: CourtBooking["status"];
  payment: { state: string; total: number; paid: number; remaining: number; dueBy: string | null };
};

const fromGuest = (booking: GuestBooking): CreatedBooking => ({
  code: booking.code,
  status: booking.status,
  total: booking.payment.total,
  paid: booking.payment.paid,
  dueBy: booking.payment.dueBy,
});

/** Các khoản giảm của một đơn, theo thứ tự áp dụng */
/** Dịch vụ của sân khách chọn lúc đặt */
export type ServiceLine = { serviceId: number; quantity: number };

export type OrderQuote = {
  /** Số khung giờ do gói nhiều buổi chi trả */
  packageSessions: number;
  subtotal: number;
  promotionDiscount: number;
  systemDiscount: number;
  couponDiscount: number;
  /** Tiền thuê huấn luyện viên (đã nằm trong `total`) */
  coachTotal: number;
  /** Tiền dịch vụ khách chọn lúc đặt (đã nằm trong `total`) */
  serviceTotal: number;
  services: { serviceId: number; name: string; quantity: number; amount: number }[];
  total: number;
  promotions: { id: number; name: string; discountAmount: number }[];
  system: { type: string; label: string; discountAmount: number }[];
  coupons: { code: string; name: string; type: string; value: number; discountAmount: number }[];
};

export const courtBookingApi = {
  /** Sân đã có tài khoản nhận tiền chưa; lỗi mạng thì coi là đã sẵn sàng (khi tạo đơn backend vẫn chặn nếu chưa) */
  paymentReady: async (courtId: number): Promise<boolean> => {
    try {
      const result = await backendFetch<{ ready: boolean }>(`/courts/${courtId}/payment-ready`, {
        method: "GET",
      });
      return result.ready;
    } catch {
      return true;
    }
  },
  availability: (courtId: number, date: string) =>
    backendFetch<CourtAvailability>(`/courts/${courtId}/availability?date=${date}`, {
      method: "GET",
    }),
  quote: (courtId: number, slot: SlotRequest) =>
    backendFetch<{ price: number }>(`/courts/${courtId}/quote`, { body: slot }),
  createGuest: async (
    body: {
      courtId: number;
      slots: SlotRequest[];
      buyer: BuyerInfo;
      note?: string;
      couponCodes?: string[];
      coachId?: number;
      services?: ServiceLine[];
      customerPackageId?: number;
    },
    forwardedFor: string | null,
  ) => fromGuest(await backendFetch<GuestBooking>("/guest/court-bookings", { body, forwardedFor })),
  createCustomer: async (
    accessToken: string,
    body: {
      courtId: number;
      slots: SlotRequest[];
      note?: string;
      couponCodes?: string[];
      customerPackageId?: number;
      coachId?: number;
      services?: ServiceLine[];
    },
    forwardedFor: string | null,
  ): Promise<CreatedBooking> => {
    const booking = await backendFetch<CourtBooking>("/court-bookings", {
      body,
      accessToken,
      forwardedFor,
    });
    return {
      code: booking.code,
      status: booking.status,
      total: booking.totalAmount,
      paid: booking.paidAmount,
      dueBy: booking.status === "pending" ? booking.expiresAt : null,
    };
  },
  /** Báo giá cả đơn: khuyến mãi, giảm nhiều khung hoặc cả ngày, mã giảm giá (khách đăng nhập dùng được mã cá nhân) */
  quoteOrder: (
    body: {
      courtId: number;
      slots: SlotRequest[];
      couponCodes?: string[];
      customerPackageId?: number;
      coachId?: number;
      services?: ServiceLine[];
      phone?: string;
    },
    accessToken: string | null,
  ) =>
    backendFetch<OrderQuote>(
      accessToken ? "/court-bookings/quote" : "/guest/court-bookings/quote",
      { body, ...(accessToken ? { accessToken } : {}) },
    ),
  guestStatus: (code: string, phone: string) =>
    backendFetch<PaymentStatus>(
      `/guest/court-bookings/${encodeURIComponent(code)}/payment-status?phone=${encodeURIComponent(phone)}`,
      { method: "GET" },
    ),
  customerStatus: async (accessToken: string, code: string): Promise<PaymentStatus> => {
    const booking = await backendFetch<CourtBooking>(
      `/court-bookings/${encodeURIComponent(code)}`,
      { method: "GET", accessToken },
    );
    const remaining = Math.max(0, booking.totalAmount - booking.paidAmount);
    return {
      code: booking.code,
      status: booking.status,
      payment: {
        state: remaining === 0 ? "paid" : "unpaid",
        total: booking.totalAmount,
        paid: booking.paidAmount,
        remaining,
        dueBy: booking.status === "pending" ? booking.expiresAt : null,
      },
    };
  },
  guestList: (phone: string, forwardedFor: string | null) =>
    backendFetch<{ items: GuestOrder[] }>(
      `/guest/court-bookings?phone=${encodeURIComponent(phone)}`,
      { method: "GET", forwardedFor },
    ),
  /** Dịch vụ của sân (từ trang chi tiết công khai) để khách chọn đặt thêm */
  courtServices: async (slug: string) => {
    const court = await backendFetch<{
      services: {
        id: number;
        name: string;
        unit: string | null;
        price: number;
        /** Dịch vụ cho thuê vật tư trong kho */
        rental?: boolean;
        /** Số còn cho thuê (chỉ khi `rental`) */
        stock?: number | null;
      }[];
    }>(`/courts/${encodeURIComponent(slug)}`, { method: "GET" });
    return court.services;
  },
  /** Khách vãng lai đặt thêm dịch vụ vào đơn đã thanh toán; `diff` là số còn phải chuyển */
  guestExtra: (
    code: string,
    phone: string,
    services: { serviceId: number; quantity: number }[],
    slots: SlotRequest[],
    forwardedFor: string | null,
  ) =>
    backendFetch<{ diff: number; charge: TransferInfo | null }>(
      `/guest/court-bookings/${encodeURIComponent(code)}/extra`,
      { body: { phone, extra: { services, slots } }, forwardedFor },
    ),
  guestExtraQr: (code: string, phone: string) =>
    backendFetch<{ diff: number; charge: TransferInfo | null }>(
      `/guest/court-bookings/${encodeURIComponent(code)}/extra-charge-qr`,
      { body: { phone } },
    ),
  /** `null`: đơn không còn chờ thanh toán hoặc chưa cấu hình tài khoản nhận tiền */
  /** Tải ảnh biên lai chuyển khoản (multipart): khách đăng nhập kèm token, khách vãng lai kèm số điện thoại */
  uploadProof: async (
    code: string,
    file: File,
    auth: { accessToken: string } | { phone: string } | { byCode: true },
  ): Promise<{ bankTransferStatus: string }> => {
    const body = new FormData();
    if ("phone" in auth) body.append("phone", auth.phone);
    body.append("file", file, file.name);
    const path =
      "byCode" in auth
        ? `/guest/court-bookings/by-code/${encodeURIComponent(code)}/payment-proof`
        : "phone" in auth
          ? `/guest/court-bookings/${encodeURIComponent(code)}/payment-proof`
          : `/court-bookings/${encodeURIComponent(code)}/payment-proof`;
    let response: Response;
    try {
      response = await fetch(`${env.backendUrl}${path}`, {
        method: "POST",
        headers: "accessToken" in auth ? { Authorization: `Bearer ${auth.accessToken}` } : {},
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ datgio.vn.");
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as { code?: unknown; message?: unknown };
      throw new BackendError(
        response.status,
        typeof error.code === "string" ? error.code : "upload_failed",
        typeof error.message === "string" ? error.message : "Không tải được ảnh lên.",
      );
    }
    return data as { bankTransferStatus: string };
  },
  /** Gói còn dùng được của một số điện thoại ở một sân (khách vãng lai chọn khi đặt) */
  guestPackages: (courtId: number, phone: string) =>
    backendFetch<{ items: MyPackage[] }>(
      `/guest/court-bookings/packages?courtId=${courtId}&phone=${encodeURIComponent(phone)}`,
      { method: "GET" },
    ),
  /** Gói đang bán của một sân (API công khai `GET /court-packages`) */
  packagePlans: (courtId: number) =>
    backendFetch<{ items: PlanOnSale[] }>(`/court-packages?courtId=${courtId}`, {
      method: "GET",
    }),
  /** Khách vãng lai tạo đơn mua gói bằng QR (tên và số điện thoại) */
  guestBuyPackage: (
    planId: number,
    buyer: { name: string; phone: string },
    forwardedFor: string | null,
  ) =>
    backendFetch<PackageOrder>("/guest/court-package-orders", {
      body: { planId, buyer },
      forwardedFor,
    }),
  guestPackageOrder: (code: string, phone: string) =>
    backendFetch<PackageOrder>(
      `/guest/court-package-orders/${encodeURIComponent(code)}?phone=${encodeURIComponent(phone)}`,
      { method: "GET" },
    ),
  /** Tải ảnh biên lai cho đơn mua gói của khách vãng lai (multipart, kèm số điện thoại) */
  guestUploadPackageProof: async (code: string, phone: string, file: File) => {
    const body = new FormData();
    body.append("phone", phone);
    body.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(
        `${env.backendUrl}/guest/court-package-orders/${encodeURIComponent(code)}/payment-proof`,
        { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(60_000) },
      );
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ datgio.vn.");
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as { code?: unknown; message?: unknown };
      throw new BackendError(
        response.status,
        typeof error.code === "string" ? error.code : "upload_failed",
        typeof error.message === "string" ? error.message : "Không tải được ảnh lên.",
      );
    }
    return data as PackageOrder;
  },
  /** Trang xem đơn công khai theo mã đơn (không cần số điện thoại; tên và số điện thoại người đặt đã bị che) */
  byCode: (code: string) =>
    backendFetch<PublicOrder>(`/guest/court-bookings/by-code/${encodeURIComponent(code)}`, {
      method: "GET",
    }),
  transferByCode: (code: string) =>
    backendFetch<TransferInfo | null>(
      `/guest/court-bookings/by-code/${encodeURIComponent(code)}/transfer`,
      { method: "GET" },
    ),
  payosByCode: (code: string) =>
    backendFetch<PayosLink>(`/guest/court-bookings/by-code/${encodeURIComponent(code)}/payos`, {
      method: "POST",
    }),
  guestTransfer: (code: string, phone: string) =>
    backendFetch<TransferInfo | null>(
      `/guest/court-bookings/${encodeURIComponent(code)}/transfer?phone=${encodeURIComponent(phone)}`,
      { method: "GET" },
    ),
  /** Đăng ký báo khi một khung giờ đã kín có chỗ trống (khách đăng nhập) */
  registerWaitlist: (
    accessToken: string,
    body: { unitId: number; date: string; timeSlotId: number },
  ) => backendFetch<{ id: number; message: string }>("/court-waitlist", { body, accessToken }),
  /** Kết quả thanh toán PayOS theo mã giao dịch (trang quay về sau PayOS) */
  payosReturn: (orderCode: string) =>
    backendFetch<{ code: string; status: CourtBooking["status"]; paid: number; total: number }>(
      `/guest/court-bookings/payos-return/${encodeURIComponent(orderCode)}`,
      { method: "GET" },
    ),
  guestPayos: (code: string, phone: string) =>
    backendFetch<PayosLink>(
      `/guest/court-bookings/${encodeURIComponent(code)}/payos?phone=${encodeURIComponent(phone)}`,
      { method: "POST" },
    ),
  customerPayos: (accessToken: string, code: string) =>
    backendFetch<PayosLink>(`/court-bookings/${encodeURIComponent(code)}/payos`, {
      method: "POST",
      accessToken,
    }),
  customerTransfer: (accessToken: string, code: string) =>
    backendFetch<TransferInfo | null>(`/court-bookings/${encodeURIComponent(code)}/transfer`, {
      method: "GET",
      accessToken,
    }),
};
