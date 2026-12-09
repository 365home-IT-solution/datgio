import type { UnitSlot } from "@/types/admin";
import { fromNumber, toAmount } from "./format";

/** Thứ trong tuần theo số lưu ở backend: 1 = Thứ 2 … 7 = Chủ nhật */
export const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** Khung giờ đang soạn: giờ và giá là chuỗi như trong ô nhập; `key` để React nhận ra hàng khi thêm hoặc xoá */
export type SlotDraft = {
  key: string;
  start: string;
  end: string;
  /** Nhãn khung giờ (vd "Ca sáng"), để trống nếu không đặt */
  label: string;
  price: string;
  /** Các ngày bị chặn, giữ nguyên khi lưu lại */
  blockedDates: string[];
};

let counter = 0;
const newKey = () => `slot-${++counter}`;

export const emptySlot = (patch: Partial<Omit<SlotDraft, "key">> = {}): SlotDraft => ({
  key: newKey(),
  start: "06:00",
  end: "07:00",
  label: "",
  price: "",
  blockedDates: [],
  ...patch,
});

/** Giới hạn của "đặt giá ngẫu nhiên" (như `RoomSlotRandomizer` của 365sport): số khung giờ, giờ mở và đóng cửa */
export const RANDOM_SLOT_MIN = 1;
export const RANDOM_SLOT_MAX = 17;
export const RANDOM_SLOT_DEFAULT = 8;
const RANDOM_OPEN_HOUR = 5;
const RANDOM_CLOSE_HOUR = 22;

/** Số nguyên ngẫu nhiên trong [min, max] */
const randomInt = (min: number, max: number, rng: () => number) =>
  min + Math.floor(rng() * (max - min + 1));

const hourClock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/**
 * Sinh sẵn một bộ khung giờ và giá gợi ý để người dùng xem rồi mới lưu, đúng thuật toán của 365sport: `count` khung 1
 * giờ liền nhau (1 đến 17, mặc định 8) trong 05:00 đến 22:00, giờ bắt đầu đầu tiên ngẫu nhiên từ 5 đến (22 trừ
 * `count`). Khung bắt đầu từ 17 đến dưới 21 giờ là cao điểm: giá 200.000 đến 300.000; còn lại 100.000 đến 180.000; đều
 * làm tròn xuống 10.000. Nhãn là "HH:MM - HH:MM".
 */
export function randomSlots(count: number, rng: () => number = Math.random): SlotDraft[] {
  const wanted = Number.isFinite(count) ? Math.trunc(count) : RANDOM_SLOT_DEFAULT;
  const total = Math.min(RANDOM_SLOT_MAX, Math.max(RANDOM_SLOT_MIN, wanted));
  const first = randomInt(RANDOM_OPEN_HOUR, RANDOM_CLOSE_HOUR - total, rng);
  return Array.from({ length: total }, (_, index) => {
    const hour = first + index;
    const peak = hour >= 17 && hour < 21;
    const price = peak ? randomInt(200_000, 300_000, rng) : randomInt(100_000, 180_000, rng);
    return emptySlot({
      start: hourClock(hour),
      end: hourClock(hour + 1),
      label: `${hourClock(hour)} - ${hourClock(hour + 1)}`,
      price: String(Math.floor(price / 10_000) * 10_000),
    });
  });
}

export const cloneSlots = (slots: SlotDraft[]): SlotDraft[] =>
  slots.map((slot) => ({ ...slot, key: newKey(), blockedDates: [...slot.blockedDates] }));

const toClock = (minute: number): string => {
  // 1440 → "00:00" (hết ngày); quá 1440 là qua đêm: giờ kết thúc nằm ở ngày hôm sau
  const m = minute >= 1440 ? minute - 1440 : minute;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const toDrafts = (slots: UnitSlot[]): SlotDraft[] =>
  slots.map((slot) =>
    emptySlot({
      start: toClock(slot.startMinute),
      end: toClock(slot.endMinute),
      label: slot.label ?? "",
      price: fromNumber(slot.price),
      blockedDates: slot.blockedDates ?? [],
    }),
  );

const toMinutes = (clock: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(clock);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * Khung giờ đang soạn → dữ liệu gửi API, hoặc `error` tiếng Việt nếu chưa hợp lệ. `label` (vd "Sân 2") để báo lỗi chỉ
 * đúng sân chơi. Giờ kết thúc 00:00 nghĩa là hết ngày (24:00); giờ kết thúc nhỏ hơn giờ bắt đầu (vd 22:00 - 02:00) là khung
 * giờ qua đêm, kết thúc ở ngày hôm sau.
 */
export function fromDrafts(
  drafts: SlotDraft[],
  label: string,
): { slots: UnitSlot[] } | { error: string } {
  if (drafts.length === 0) return { error: `${label}: thêm ít nhất một khung giờ.` };
  const slots: UnitSlot[] = [];
  const seen = new Set<string>();
  for (const [index, row] of drafts.entries()) {
    const where = `${label}, khung giờ ${index + 1}`;
    const start = toMinutes(row.start);
    let end = row.end === "00:00" ? 1440 : toMinutes(row.end);
    if (start === null || end === null) return { error: `${where}: nhập giờ bắt đầu và kết thúc.` };
    if (start === end) return { error: `${where}: giờ kết thúc phải khác giờ bắt đầu.` };
    if (end < start) end += 1440;
    if (end - start > 24 * 60) return { error: `${where}: một khung giờ tối đa 24 giờ.` };
    if (row.label.trim().length > 100) return { error: `${where}: nhãn tối đa 100 ký tự.` };
    const price = toAmount(row.price);
    if (price === null || Number.isNaN(price) || price < 0 || !Number.isInteger(price)) {
      return { error: `${where}: nhập giá là số nguyên, ví dụ 350000.` };
    }
    const key = `${start}-${end}`;
    if (seen.has(key)) return { error: `${where}: trùng giờ bắt đầu và kết thúc với khung khác.` };
    seen.add(key);
    slots.push({
      startMinute: start,
      endMinute: end,
      label: row.label.trim() || null,
      price,
      blockedDates: row.blockedDates,
    });
  }
  return {
    slots: slots.sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute),
  };
}

/** Phút từ 0 giờ → "06:00"; quá 1440 là giờ của ngày hôm sau */
export function formatClock(minute: number): string {
  return toClock(minute);
}

/** "06:00 - 07:00", thêm "(Qua đêm)" khi khung kết thúc ở ngày hôm sau */
export function slotName(slot: { startMinute: number; endMinute: number }): string {
  return `${toClock(slot.startMinute)} - ${toClock(slot.endMinute)}${slot.endMinute > 1440 ? " (Qua đêm)" : ""}`;
}
