import "server-only";
import { env } from "@/config/env";
import type { CourtBooking } from "@/types/admin";
import type { TransferInfo } from "./court-booking-public";
import { BackendError, backendFetch } from "./client";

/** Đơn đặt sân của khách đang đăng nhập (API `GET /court-bookings`) */
export type MyCourtBookings = {
  items: CourtBooking[];
  total: number;
  page: number;
  limit: number;
  /** Các sân khách từng đặt, để lọc */
  courts: { id: number; name: string }[];
};

/** Gói nhiều buổi của tôi (API `GET /court-my-packages`) và gói đang bán (`GET /court-packages`) */
export type MyPackage = {
  id: number;
  courtId: number;
  /** Sân chơi được dùng gói; rỗng là mọi sân chơi của sân */
  unitIds: number[];
  courtName: string;
  name: string;
  sessionsTotal: number;
  sessionsRemaining: number;
  expiresAt: string | null;
  valid: boolean;
};
export type PlanOnSale = {
  id: number;
  courtId: number;
  courtName: string;
  name: string;
  sessionsCount: number;
  price: number;
  validityDays: number | null;
};

/** Đơn mua gói bằng QR (API `court-package-orders`): chờ thanh toán thì kèm thông tin chuyển khoản */
export type PackageOrder = {
  code: string;
  name: string;
  courtName: string;
  sessionsCount: number;
  amount: number;
  status: "pending" | "paid" | "expired" | "cancelled";
  expiresAt: string;
  bankTransferStatus: "pending" | "rejected" | "approved" | null;
  transfer: TransferInfo | null;
};

/** Yêu cầu hoá đơn VAT của tôi (API `GET /court-invoices`) */
export type MyInvoice = {
  id: number;
  bookingCode: string;
  companyName: string;
  taxCode: string;
  status: "pending" | "issued" | "rejected";
  invoiceNumber: string | null;
  invoiceFile: string | null;
  /** Admin đã tải tệp hoá đơn lên: khách tải qua `/api/account/court-invoices/{id}/file` */
  hasInvoiceFile?: boolean;
  rejectReason: string | null;
};

/** Đăng ký chờ khung giờ (API `GET /court-waitlist`) và thông báo (`GET /court-notifications`) */
export type MyWaitlist = {
  id: number;
  court: string;
  unit: string;
  date: string;
  startMinute: number;
  endMinute: number;
};
export type MyNotification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  bookingCode: string | null;
  createdAt: string;
  read: boolean;
};

/** Chat hỗ trợ với quản trị (API `/chat`) */
export type ChatMessage = {
  id: string;
  orderId: number | null;
  senderType: "customer" | "admin";
  senderName: string | null;
  body: string;
  readAt: string | null;
  createdAt: string | null;
};
export type ChatThread = {
  conversationId: string;
  unread: number;
  messages: ChatMessage[];
  hasMore: boolean;
};

/** Mã giảm giá còn dùng được của tôi (API `GET /court-coupons/mine`) */
export type MyCoupon = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  type: "percentage" | "fixed";
  value: number;
  /** all = mọi sân, court = một sân, slot = khung giờ cụ thể */
  applyType: string;
  courtId: number | null;
  minOrderValue: number | null;
  maxDiscount: number | null;
  usageRemaining: number | null;
  endAt: string | null;
  /** Trạng thái khi lấy với `all=1`: dùng được, chưa đến ngày, hết hạn, đã tắt, hết lượt */
  state?: "usable" | "upcoming" | "expired" | "disabled" | "exhausted";
  startAt?: string | null;
};

/** Hồ sơ của tôi (API `GET /auth/me`, `PATCH /auth/customers/me`) */
export type MyProfile = {
  id: string;
  phone: string;
  fullName: string | null;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  hasPassword: boolean;
};

/** Giới thiệu bạn bè của tôi (API `GET /court-referral`) */
export type MyReferral = {
  enabled: boolean;
  code: string | null;
  referredCount: number;
  rewardedCount: number;
  couponType: "percentage" | "fixed";
  refereeValue: number;
  referrerValue: number;
  validityDays: number;
};

/** Điểm thưởng của tôi (API `GET /court-my-points`) và mã giảm giá sinh ra khi đổi điểm */
export type MyPoints = {
  balance: number;
  /** Hạng thành viên hiện tại và tiến độ lên hạng kế tiếp (tính theo tổng chi tiêu) */
  membership?: {
    tier: { name: string; color: string } | null;
    totalSpending: number;
    next: { name: string; color: string; minSpending: number; remaining: number } | null;
  };
  rules: {
    earnVndPerPoint: number;
    pointValueVnd: number;
    minRedeemPoints: number;
    couponDays: number;
  };
  transactions: {
    id: number;
    type: "earn" | "revoke" | "redeem" | "adjust";
    points: number;
    balanceAfter: number;
    couponCode: string | null;
    note: string | null;
    createdAt: string;
  }[];
};
export type RedeemedCoupon = {
  code: string;
  value: number;
  expiresAt: string | null;
  balance: number;
};

export type CancelPreview = {
  canCancel: boolean;
  /** true = đơn chưa thanh toán, huỷ ngay; false = gửi yêu cầu để chi nhánh duyệt */
  immediate: boolean;
  refundPercent: number;
  refundAmount: number;
  requestStatus: string | null;
  reason: string | null;
};
export type RescheduleResult = {
  slots?: {
    unitName: string;
    date: string;
    startMinute: number;
    endMinute: number;
    price: number;
  }[];
};
export type CheckInCode = {
  checkInCode: string;
  checkedInAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
};

const get = <T>(path: string, accessToken?: string) =>
  backendFetch<T>(path, { method: "GET", ...(accessToken ? { accessToken } : {}) });

export const accountApi = {
  booking: (accessToken: string, code: string) =>
    get<CourtBooking>(`/court-bookings/${encodeURIComponent(code)}`, accessToken),
  cancelPreview: (accessToken: string, code: string) =>
    get<CancelPreview>(`/court-bookings/${encodeURIComponent(code)}/cancel-preview`, accessToken),
  cancelBooking: (accessToken: string, code: string, reason: string | undefined) =>
    backendFetch<{ requested?: boolean }>(`/court-bookings/${encodeURIComponent(code)}/cancel`, {
      body: reason ? { reason } : {},
      accessToken,
    }),
  reschedule: (
    accessToken: string,
    code: string,
    body: { date: string; startMinute: number; dryRun: boolean },
  ) =>
    backendFetch<RescheduleResult>(`/court-bookings/${encodeURIComponent(code)}/reschedule`, {
      body,
      accessToken,
    }),
  checkInCode: (accessToken: string, code: string) =>
    get<CheckInCode>(`/court-bookings/${encodeURIComponent(code)}/check-in-code`, accessToken),
  courtBookings: (accessToken: string, page = 1, limit = 20, courtId?: number) =>
    get<MyCourtBookings>(
      `/court-bookings?page=${page}&limit=${limit}${courtId ? `&courtId=${courtId}` : ""}`,
      accessToken,
    ),
  points: (accessToken: string) => get<MyPoints>("/court-my-points", accessToken),
  referral: (accessToken: string) => get<MyReferral>("/court-referral", accessToken),
  profile: (accessToken: string) => get<MyProfile>("/auth/me", accessToken),
  updateProfile: (accessToken: string, body: { fullName: string; dateOfBirth: string }) =>
    backendFetch<MyProfile>("/auth/customers/me", { method: "PATCH", body, accessToken }),
  changePassword: (accessToken: string, body: { currentPassword?: string; newPassword: string }) =>
    backendFetch<{ ok: true }>("/auth/customers/change-password", { body, accessToken }),
  deactivate: (accessToken: string) =>
    backendFetch<{ ok: true }>("/auth/customers/deactivate", { method: "POST", accessToken }),
  deleteAccount: (accessToken: string) =>
    backendFetch<{ ok: true }>("/auth/customers/account", { method: "DELETE", accessToken }),
  redeemPoints: (accessToken: string, points: number) =>
    backendFetch<RedeemedCoupon>("/court-my-points/redeem", { body: { points }, accessToken }),
  packages: (accessToken: string) => get<{ items: MyPackage[] }>("/court-my-packages", accessToken),
  plansOnSale: () => get<{ items: PlanOnSale[] }>("/court-packages"),
  buyPackage: (accessToken: string, planId: number, forwardedFor: string | null) =>
    backendFetch<PackageOrder>("/court-package-orders", {
      body: { planId },
      accessToken,
      forwardedFor,
    }),
  packageOrder: (accessToken: string, code: string) =>
    get<PackageOrder>(`/court-package-orders/${encodeURIComponent(code)}`, accessToken),
  /** Tải ảnh biên lai cho đơn mua gói (multipart) */
  uploadPackageProof: async (accessToken: string, code: string, file: File) => {
    const body = new FormData();
    body.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(
        `${env.backendUrl}/court-package-orders/${encodeURIComponent(code)}/payment-proof`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body,
          cache: "no-store",
          signal: AbortSignal.timeout(60_000),
        },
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
  invoices: (accessToken: string) => get<{ items: MyInvoice[] }>("/court-invoices", accessToken),
  requestInvoice: (
    accessToken: string,
    code: string,
    body: {
      companyName: string;
      taxCode: string;
      address: string;
      email: string;
      note?: string | null;
    },
  ) =>
    backendFetch<MyInvoice>(`/court-bookings/${encodeURIComponent(code)}/invoice`, {
      body,
      accessToken,
    }),
  waitlist: (accessToken: string) => get<{ items: MyWaitlist[] }>("/court-waitlist", accessToken),
  removeWaitlist: (accessToken: string, id: number) =>
    backendFetch<{ id: number }>(`/court-waitlist/${id}`, { method: "DELETE", accessToken }),
  notifications: (accessToken: string) =>
    get<{ items: MyNotification[]; unread: number }>("/court-notifications", accessToken),
  readNotifications: (accessToken: string) =>
    backendFetch<{ updated: number }>("/court-notifications/read-all", {
      method: "POST",
      accessToken,
    }),
  chat: (accessToken: string, beforeId?: string) =>
    get<ChatThread>(`/chat?limit=50${beforeId ? `&beforeId=${beforeId}` : ""}`, accessToken),
  sendChat: (accessToken: string, body: string) =>
    backendFetch<ChatMessage>("/chat/messages", { body: { body }, accessToken }),
  readChat: (accessToken: string) =>
    backendFetch<{ ok: true }>("/chat/read", { method: "POST", accessToken }),
  coupons: (accessToken: string) => get<{ items: MyCoupon[] }>("/court-coupons/mine", accessToken),
  /** Cả mã hết hạn, đã tắt, hết lượt, chưa đến ngày (kèm `state`) cho trang Mã giảm giá của tôi */
  allCoupons: (accessToken: string) =>
    get<{ items: MyCoupon[] }>("/court-coupons/mine?all=1", accessToken),
};
