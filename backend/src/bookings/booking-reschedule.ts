import { apiError } from "../common/errors.js";

/** Khách tự đổi tối đa số lần này (admin không giới hạn) */
export const CUSTOMER_MAX_RESCHEDULES = 1;
/** Khách chỉ được đổi khi khung giờ đầu tiên còn cách ít nhất từng này phút */
export const CUSTOMER_MIN_LEAD_MINUTES = 6 * 60;

type SlotPosition = { date: string; startMinute: number; endMinute: number };

const dayNumber = (date: string) =>
  Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);
const dateOf = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

/**
 * Dịch mọi khung giờ của đơn cùng một khoảng sao cho khung sớm nhất bắt đầu đúng ở `target`; độ dài từng khung và
 * khoảng cách giữa các khung giữ nguyên. Một khung giờ không được vượt qua nửa đêm sang ngày kế tiếp.
 */
export function shiftSlots<T extends SlotPosition>(
  slots: T[],
  target: { date: string; startMinute: number },
): T[] {
  const first = [...slots].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute,
  )[0];
  const delta =
    dayNumber(target.date) * 1440 +
    target.startMinute -
    (dayNumber(first.date) * 1440 + first.startMinute);
  return slots.map((slot) => {
    const start = dayNumber(slot.date) * 1440 + slot.startMinute + delta;
    const day = Math.floor(start / 1440);
    const startMinute = start - day * 1440;
    const endMinute = startMinute + (slot.endMinute - slot.startMinute);
    if (endMinute > 1440) {
      throw apiError(
        400,
        "reschedule_crosses_midnight",
        "Khung giờ mới vượt qua nửa đêm, vui lòng chọn giờ bắt đầu sớm hơn.",
      );
    }
    return { ...slot, date: dateOf(day), startMinute, endMinute };
  });
}
