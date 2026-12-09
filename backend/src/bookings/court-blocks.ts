import { overlaps } from "./booking-pricing.js";

/** Một khoá khung giờ như lưu trong `court_slot_blocks` (chỉ các cột dùng để kiểm tra) */
export type BlockRow = {
  unit_id: bigint | null;
  date_from: Date;
  date_to: Date;
  start_minute: number;
  end_minute: number;
};

const dayText = (value: Date) => value.toISOString().slice(0, 10);

/**
 * Khung giờ `[start, end)` của sân chơi `unitId` vào ngày `date` (YYYY-MM-DD) có nằm trong một khoá không.
 * Khoá không có `unit_id` áp dụng cho mọi sân chơi của cơ sở.
 */
export function isBlocked(
  blocks: BlockRow[],
  unitId: bigint,
  date: string,
  start: number,
  end: number,
): boolean {
  // Khung giờ qua đêm (end > 1440): phần sau 24 giờ rơi vào ngày hôm sau
  if (end > 1440) {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return (
      isBlocked(blocks, unitId, date, start, 1440) ||
      isBlocked(blocks, unitId, next.toISOString().slice(0, 10), 0, end - 1440)
    );
  }
  return blocks.some(
    (block) =>
      (block.unit_id === null || block.unit_id === unitId) &&
      dayText(block.date_from) <= date &&
      date <= dayText(block.date_to) &&
      overlaps(start, end, block.start_minute, block.end_minute),
  );
}
