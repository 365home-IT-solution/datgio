/**
 * Đơn đặt phòng sau bước "Đặt phòng": kiểu dữ liệu và hàm thuần (không React, không DOM).
 * Chưa có API đặt phòng: đơn là dữ liệu mẫu, lưu ở `booking-order-store.ts`.
 */

/** Thời gian giữ phòng chờ thanh toán (phút), như 365home.vn */
export const HOLD_MINUTES = 15;

export type BookingStatus = "pending" | "paid";

export type BookingSlot = {
  /** Nhãn ghi sẵn: "T3 17/11", "10:30 - 13:20" */
  date: string;
  time: string;
  price: number;
  /** Bắt đầu / kết thúc (ms, giờ máy người đặt); khung qua đêm kết thúc ngày hôm sau */
  startAt: number;
  endAt: number;
};

export type BookingOrder = {
  /** Mã đơn, vd "365H-482913"; cũng là nội dung chuyển khoản */
  id: string;
  /** Thời điểm tạo đơn (ms), tính hạn giữ phòng */
  createdAt: number;
  status: BookingStatus;
  /** Thời điểm bấm "Tôi đã thanh toán" (ms) */
  paidAt?: number;
  /** Số điện thoại tài khoản đang đăng nhập lúc đặt; null = khách không đăng nhập */
  owner: string | null;
  room: {
    name: string;
    listingName: string;
    area: string;
    /** Toạ độ [vĩ độ, kinh độ] để hiện bản đồ đường đi */
    position: [number, number];
    photo: string | null;
    /** Trang phòng, để đặt lại khi hết giờ giữ phòng */
    href: string;
    rating: number;
    reviewCount: number;
  };
  /** Các khung đã đặt, theo thứ tự thời gian */
  slots: BookingSlot[];
  guests: number;
  services: { name: string; count: number; total: number }[];
  price: {
    base: number;
    discountPercent: number;
    discount: number;
    services: number;
    total: number;
  };
  contact: {
    name: string;
    /** Số điện thoại che bớt, vd "0912 *** 678": không giữ số đầy đủ trên trình duyệt */
    phone: string;
  };
};

/**
 * Trạng thái đơn theo thời gian:
 * - `pending`: chờ thanh toán, còn trong thời gian giữ phòng
 * - `expired`: quá thời gian giữ phòng mà chưa thanh toán (đơn bị huỷ)
 * - `upcoming` / `ongoing` / `past`: đã thanh toán, chưa tới / đang trong / đã qua các khung giờ
 */
export type BookingPhase = "pending" | "expired" | "upcoming" | "ongoing" | "past";

/** Mã đơn ngẫu nhiên "365H-" + 6 số */
export function newBookingId(): string {
  return `365H-${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
}

/** "0912345678" → "0912 *** 678" */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length < 7 ? digits : `${digits.slice(0, 4)} *** ${digits.slice(-3)}`;
}

/** Hạn giữ phòng (ms) */
export function holdDeadline(order: BookingOrder): number {
  return order.createdAt + HOLD_MINUTES * 60_000;
}

/** Số giây còn lại → "14:05" */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** Bắt đầu khung đầu tiên (ms) */
export function orderStart(order: BookingOrder): number {
  return Math.min(...order.slots.map((slot) => slot.startAt));
}

/** Kết thúc khung cuối cùng (ms) */
export function orderEnd(order: BookingOrder): number {
  return Math.max(...order.slots.map((slot) => slot.endAt));
}

export function bookingPhase(order: BookingOrder, now: number): BookingPhase {
  if (order.status === "pending") return now < holdDeadline(order) ? "pending" : "expired";
  if (now < orderStart(order)) return "upcoming";
  return now < orderEnd(order) ? "ongoing" : "past";
}

export const PHASE_LABELS: Record<BookingPhase, string> = {
  pending: "Chờ thanh toán",
  expired: "Đã huỷ",
  upcoming: "Đã xác nhận",
  ongoing: "Đang ở",
  past: "Đã hoàn thành",
};

/** Đơn mẫu cũ (trước khi lưu giờ bắt đầu / kết thúc, toạ độ) thì bỏ qua */
export function isBookingOrder(value: unknown): value is BookingOrder {
  const order = value as Partial<BookingOrder> | null;
  return Boolean(
    order &&
    typeof order.id === "string" &&
    Array.isArray(order.slots) &&
    order.slots.length > 0 &&
    order.slots.every((slot) => typeof slot.startAt === "number") &&
    Array.isArray(order.room?.position),
  );
}
