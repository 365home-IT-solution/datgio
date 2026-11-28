import { apiError } from "../common/errors.js";
import { boardedPrice, winningBoard, type BoardRule } from "./price-boards.js";

/** "2026-11-29" → thứ 1..7 (Thứ 2 … Chủ nhật), tính theo lịch, không phụ thuộc múi giờ máy chủ */
export function weekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Một khung giờ của sân chơi kèm giá của khung (như `room_time_slots` của 365sport) */
export type PricedSlot = {
  /** Mã khung giờ (court_time_slots) */
  id: number;
  startMinute: number;
  endMinute: number;
  /** Nhãn khung giờ (vd "Ca sáng"), rỗng nếu chưa đặt */
  label: string | null;
  price: number;
  /** Các ngày bị chặn của khung (YYYY-MM-DD) */
  blockedDates: Set<string>;
};

/** Khung giờ và giá của một sân chơi, kèm các bảng giá nâng cao đang bật áp dụng cho sân chơi này */
export type PricingTable = {
  slots: PricedSlot[];
  /** Bảng thắng theo ngày được chọn khi báo giá */
  boards?: BoardRule[];
};

export type SlotQuote = {
  price: number;
  /** Mã khung giờ đã chọn */
  timeSlotId: number;
  label: string | null;
};

/** Khung giờ hợp lệ: giờ kết thúc sau giờ bắt đầu; quá 1440 là khung qua đêm (sang ngày hôm sau), tối đa 2880 */
export function assertSlotRange(startMinute: number, endMinute: number) {
  if (startMinute < 0 || startMinute >= 1440 || endMinute > 2880 || endMinute <= startMinute) {
    throw apiError(400, "slot_range_invalid", "Khung giờ không hợp lệ.");
  }
}

/** Khung giờ của sân chơi khớp đúng giờ bắt đầu và kết thúc; không có thì khách chọn sai khung */
export function findSlot(table: PricingTable, startMinute: number, endMinute: number) {
  return table.slots.find(
    (slot) => slot.startMinute === startMinute && slot.endMinute === endMinute,
  );
}

/**
 * Giá một khung giờ (như `RoomTimeSlot::priceOn` của 365sport): giá của khung, nếu có bảng giá nâng cao thắng cho ngày đặt thì
 * giá được điều chỉnh (xem `price-boards.ts`). Không nhân phút; khung phải có ở sân chơi và chưa bị chặn vào ngày đó.
 */
export function quoteSlot(
  table: PricingTable,
  date: string,
  startMinute: number,
  endMinute: number,
): SlotQuote {
  assertSlotRange(startMinute, endMinute);
  const slot = findSlot(table, startMinute, endMinute);
  if (!slot) {
    throw apiError(404, "slot_unavailable", "Khung giờ không tồn tại cho sân này.");
  }
  if (slot.blockedDates.has(date)) {
    throw apiError(409, "slot_blocked", "Khung giờ này đã bị chặn vào ngày bạn chọn.");
  }
  const board = winningBoard(table.boards ?? [], date);
  return {
    price: boardedPrice(slot.price, slot.id, board),
    timeSlotId: slot.id,
    label: slot.label,
  };
}

/** Các khung giờ đặt được của một ngày (bỏ khung bị chặn vào ngày đó), xếp theo giờ bắt đầu */
export function slotsOn(table: PricingTable, date: string): PricedSlot[] {
  return table.slots
    .filter((slot) => !slot.blockedDates.has(date))
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
}

/** Giá của một khung giờ vào một ngày sau khi áp bảng giá nâng cao thắng (null nếu sân chơi không có khung đó) */
export function priceOf(table: PricingTable, date: string, slot: PricedSlot): number {
  return boardedPrice(slot.price, slot.id, winningBoard(table.boards ?? [], date));
}

/** Hai khoảng [a1, a2) và [b1, b2) có giao nhau không */
export const overlaps = (a1: number, a2: number, b1: number, b2: number) => a1 < b2 && b1 < a2;

/**
 * Điều kiện Prisma: khung giờ `[start, end)` của `date` giao với một dòng đã lưu, kể cả dòng qua đêm của hôm trước
 * (chiếm đầu ngày này) và dòng của ngày mai khi khung giờ đang xét là qua đêm. Dòng lưu theo (ngày, phút từ 0 giờ).
 */
export function overlapWhere(date: string, start: number, end: number) {
  const day = new Date(`${date}T00:00:00Z`);
  const shift = (days: number) => {
    const copy = new Date(day);
    copy.setUTCDate(copy.getUTCDate() + days);
    return copy;
  };
  return {
    OR: [
      { slot_date: day, start_minute: { lt: end }, end_minute: { gt: start } },
      {
        slot_date: shift(-1),
        start_minute: { lt: end + 1440 },
        end_minute: { gt: start + 1440 },
      },
      ...(end > 1440
        ? [{ slot_date: shift(1), start_minute: { lt: end - 1440 }, end_minute: { gt: 0 } }]
        : []),
    ],
  };
}
