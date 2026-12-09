/**
 * Phòng và lịch trống cho bảng lịch đặt phòng. Module thuần (không React, không DOM).
 * Chưa có API đặt phòng: trả rỗng (bảng lịch tự ẩn).
 */

export type RoomSlot = {
  id: string;
  /** "HH:MM"; `end` nhỏ hơn `start` nghĩa là qua đêm */
  start: string;
  end: string;
};

export type BookableRoom = {
  id: string;
  name: string;
  /** Phòng đang flash sale: hiện biểu tượng cạnh tên */
  flashSale: boolean;
  slots: RoomSlot[];
};

export type RoomsResult = {
  rooms: BookableRoom[];
  /** true = dữ liệu mẫu, giao diện phải ghi rõ cho người xem (hiện không còn dữ liệu mẫu) */
  isSample: boolean;
};

export function getBookableRooms(): RoomsResult {
  return { rooms: [], isSample: false };
}

export function isOvernight(slot: RoomSlot): boolean {
  return slot.end < slot.start;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** yyyy-MM-dd theo giờ máy */
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** "T3", "CN" */
export function weekdayLabel(date: Date): string {
  return date.getDay() === 0 ? "CN" : `T${date.getDay() + 1}`;
}

/** "17/11" */
export function shortDate(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

/** Băm chuỗi ra số 0–99, ổn định giữa server và trình duyệt (dữ liệu mẫu không đổi khi tải lại). */
function score(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 100;
}

/** Khung giờ đã có khách (dữ liệu mẫu: khoảng 30%). */
export function isSlotBooked(room: BookableRoom, date: Date, slot: RoomSlot): boolean {
  return score(`${room.id}|${dateKey(date)}|${slot.id}`) < 30;
}

/** Cả ngày đã có khách, cho hình thức theo ngày (dữ liệu mẫu: khoảng 20%). */
export function isDayBooked(room: BookableRoom, date: Date): boolean {
  return score(`${room.id}|${dateKey(date)}|day`) < 20;
}

/** Khung giờ hôm nay đã bắt đầu thì không đặt được nữa. */
export function hasSlotStarted(date: Date, slot: RoomSlot, now: Date): boolean {
  const [hour, minute] = slot.start.split(":").map(Number);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute);
  return start <= now;
}
