import type { PillTone } from "@/features/admin/components/list-ui";
import type { CourtBooking, CourtBookingStatus } from "@/types/admin";

/** Nhãn, màu và thứ tự thẻ trạng thái của đơn đặt sân (dùng ở danh sách, chi tiết, lịch) */
export const COURT_BOOKING_STATUS: Record<CourtBookingStatus, { label: string; tone: PillTone }> = {
  pending: { label: "Chờ thanh toán", tone: "warn" },
  confirmed: { label: "Đã xác nhận", tone: "good" },
  completed: { label: "Hoàn thành", tone: "dark" },
  cancelled: { label: "Đã huỷ", tone: "bad" },
  no_show: { label: "Vắng mặt", tone: "neutral" },
};

export const COURT_BOOKING_STATUSES = Object.keys(COURT_BOOKING_STATUS) as CourtBookingStatus[];

export const COURT_BOOKING_SOURCE: Record<CourtBooking["source"], string> = {
  web: "Website",
  admin: "Tại quầy",
  app: "Ứng dụng",
};

export const PAYMENT_METHOD: Record<string, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
  payos: "PayOS",
  sepay: "Sepay",
  wallet: "Ví",
  package: "Gói buổi",
};

const pad = (value: number) => String(value).padStart(2, "0");

/** 540 → "09:00" (1440 → "24:00"; quá 1440 là qua đêm, 1560 → "02:00" của ngày hôm sau) */
export const formatMinute = (minute: number): string =>
  `${pad(Math.floor((minute > 1440 ? minute - 1440 : minute) / 60))}:${pad(minute % 60)}`;

/** (540, 660) → "09:00 - 11:00" */
export const formatRange = (start: number, end: number): string =>
  `${formatMinute(start)} - ${formatMinute(end)}`;

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "2026-11-29" → "CN 29/11/2026" (tính theo lịch, không phụ thuộc múi giờ máy) */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAY[weekday]} ${pad(day)}/${pad(month)}/${year}`;
}

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD */
export function todayVietnam(now = Date.now()): string {
  return new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Giờ hiện tại theo giờ Việt Nam, tính bằng phút từ 0 giờ */
export function nowMinuteVietnam(now = Date.now()): number {
  const vn = new Date(now + 7 * 3_600_000);
  return vn.getUTCHours() * 60 + vn.getUTCMinutes();
}

/** Cộng `days` ngày vào "YYYY-MM-DD" */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export const isDate = (value: string | undefined): value is string =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Gộp các khung giờ còn hiệu lực của đơn theo sân chơi: "Sân 1 09:00 - 11:00, Sân 2 17:00 - 18:00" */
export function slotSummary(booking: CourtBooking): string {
  const active = booking.slots.filter((slot) => slot.status === "active");
  const list = active.length > 0 ? active : booking.slots;
  return list
    .map((slot) => `${slot.unitName} ${formatRange(slot.startMinute, slot.endMinute)}`)
    .join(", ");
}

/** Ngày chơi đầu tiên và cuối cùng của đơn (đơn không có khung giờ thì null) */
export function bookingDays(booking: CourtBooking): { first: string; last: string } | null {
  const days = booking.slots.map((slot) => slot.date).sort();
  return days.length ? { first: days[0], last: days[days.length - 1] } : null;
}

/** Khoá của một ô giờ đã chọn trong lưới: `<ngày>|<phút bắt đầu>` */
export const cellKey = (date: string, start: number) => `${date}|${start}`;
