/**
 * Phòng và lịch trống cho bảng lịch đặt phòng. Module thuần (không React, không DOM).
 * Chưa có API đặt phòng: dev dùng dữ liệu mẫu, production trả rỗng (bảng lịch tự ẩn).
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
  /** true = dữ liệu mẫu (chỉ khi dev), giao diện phải ghi rõ cho người xem */
  isSample: boolean;
};

const slots = (ranges: [string, string][]): RoomSlot[] =>
  ranges.map(([start, end]) => ({ id: `${start}-${end}`, start, end }));

/** Dữ liệu MẪU: tên phòng và khung giờ hư cấu. */
const SAMPLE_ROOMS: BookableRoom[] = [
  {
    id: "pinky",
    name: "Pinky",
    flashSale: true,
    slots: slots([
      ["09:30", "12:20"],
      ["12:50", "15:40"],
      ["16:10", "19:00"],
      ["19:30", "22:20"],
      ["22:50", "08:50"],
    ]),
  },
  {
    id: "crimson",
    name: "Crimson",
    flashSale: true,
    slots: slots([
      ["09:50", "12:40"],
      ["13:10", "16:00"],
      ["16:30", "19:20"],
      ["19:50", "22:40"],
      ["23:10", "09:10"],
    ]),
  },
  {
    id: "double-deluxe-304b",
    name: "Double Deluxe 304b",
    flashSale: false,
    slots: slots([
      ["10:00", "13:00"],
      ["13:30", "16:30"],
      ["17:00", "20:00"],
      ["21:00", "09:00"],
    ]),
  },
  {
    id: "twin-superior-302a",
    name: "Twin Superior 302a",
    flashSale: false,
    slots: slots([
      ["10:00", "13:00"],
      ["13:30", "16:30"],
      ["17:00", "20:00"],
      ["21:00", "09:00"],
    ]),
  },
];

export function getBookableRooms(): RoomsResult {
  if (process.env.NODE_ENV === "production") return { rooms: [], isSample: false };
  return { rooms: SAMPLE_ROOMS, isSample: true };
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
