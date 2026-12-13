import { z } from "zod";

/**
 * Giảm giá của đơn đặt sân theo 365sport (`PromotionCalculator` và `RoomDiscountCalculator`). Thứ tự áp: nếu khách đặt đủ
 * mọi khung giờ của một sân chơi trong một ngày thì chỉ giảm "đặt cả ngày", bỏ qua khuyến mãi và giảm theo số khung;
 * ngược lại là khuyến mãi theo khung giờ, rồi giảm theo số khung. Mã giảm giá tính sau cùng trên số tiền còn lại.
 */

export type PromotionType = "percentage" | "fixed" | "increase_percentage" | "increase_fixed";

export type PromotionRule = {
  id: number;
  name: string;
  type: PromotionType;
  value: number;
  startAt: Date;
  endAt: Date;
  /** 0 = Chủ nhật … 6 = Thứ bảy; rỗng là mọi ngày */
  days: number[];
  /** Ngày loại trừ `YYYY-MM-DD` */
  excludedDates: string[];
  /** Giờ lặp lại trong ngày `HH:mm`; rỗng là cả ngày */
  timeRanges: { start: string; end: string }[];
};

export type DiscountSlot = {
  unitId: bigint;
  date: string;
  startMinute: number;
  endMinute: number;
  price: number;
  timeSlotId: bigint;
};

export type AppliedPromotion = {
  id: number;
  name: string;
  type: string;
  value: number;
  discountAmount: number;
};

export type SystemDiscount = {
  type: "full_booking" | "bulk" | "loyalty";
  label: string;
  discountAmount: number;
};

export const bulkRulesSchema = z
  .array(
    z.object({
      slots: z.number().int().min(2).max(100),
      discount: z.number().min(1).max(100),
    }),
  )
  .max(20);

export type BulkRule = z.infer<typeof bulkRulesSchema>[number];

/** Quy tắc giảm cả ngày: "10%" (phần trăm) hoặc "50000" (số tiền) */
export const fullBookingRuleSchema = z
  .string()
  .trim()
  .regex(/^(\d{1,3}(\.\d+)?%|\d{1,10})$/, 'Nhập "10%" hoặc số tiền như 50000.');

const VN_OFFSET_MS = 7 * 60 * 60_000;

/** Mốc thời gian (UTC) của một giờ trong ngày theo giờ Việt Nam; phút có thể vượt 1440 (khung qua nửa đêm) */
const instant = (date: string, minute: number) =>
  Date.parse(`${date}T00:00:00Z`) + minute * 60_000 - VN_OFFSET_MS;

const hhmm = (minute: number) => {
  const wrapped = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};

/** Khuyến mãi có áp cho khung này không: bật, trùng khoảng ngày, không bị loại, đúng thứ và giờ lặp */
export function promotionApplies(rule: PromotionRule, slot: DiscountSlot): boolean {
  const start = instant(slot.date, slot.startMinute);
  const end = instant(slot.date, slot.endMinute);
  if (!(start < rule.endAt.getTime() && end > rule.startAt.getTime())) return false;
  if (rule.excludedDates.includes(slot.date)) return false;
  const day = new Date(`${slot.date}T00:00:00Z`).getUTCDay();
  if (rule.days.length > 0 && !rule.days.includes(day)) return false;
  if (rule.timeRanges.length > 0) {
    const from = hhmm(slot.startMinute);
    const to = hhmm(slot.endMinute);
    const matched = rule.timeRanges.some(
      (range) => range.start && range.end && from < range.end && to > range.start,
    );
    if (!matched) return false;
  }
  return true;
}

/**
 * Giảm giá của khuyến mãi cho một khung: tăng giá trước rồi giảm sau. Như 365sport, khoản tăng chỉ làm đáy tính phần
 * giảm, không cộng vào tiền đơn; chỉ phần giảm được tính.
 */
export function promotionOfSlot(
  rules: PromotionRule[],
  slot: DiscountSlot,
): { discount: number; applied: AppliedPromotion[] } {
  const usable = rules.filter((rule) => promotionApplies(rule, slot));
  let final = slot.price;
  let discount = 0;
  const applied: AppliedPromotion[] = [];
  const entry = (rule: PromotionRule, amount: number): AppliedPromotion => ({
    id: rule.id,
    name: rule.name,
    type: rule.type,
    value: rule.value,
    discountAmount: Math.trunc(amount),
  });
  let afterIncrease = slot.price;
  for (const rule of usable) {
    if (rule.type === "increase_fixed") {
      afterIncrease += rule.value;
      final += rule.value;
      applied.push(entry(rule, rule.value));
    } else if (rule.type === "increase_percentage") {
      const increase = Math.round((afterIncrease * rule.value) / 100);
      afterIncrease += increase;
      final += increase;
      applied.push(entry(rule, increase));
    }
  }
  for (const rule of usable) {
    let cut = 0;
    if (rule.type === "fixed") cut = Math.min(final, rule.value);
    else if (rule.type === "percentage") cut = Math.round((final * rule.value) / 100);
    else continue;
    final -= cut;
    discount += cut;
    if (!applied.some((item) => item.id === rule.id)) applied.push(entry(rule, cut));
  }
  return { discount, applied };
}

/** Cộng dồn các khuyến mãi theo mã (một khuyến mãi áp cho nhiều khung gộp thành một dòng) */
export function sumPromotions(
  rules: PromotionRule[],
  slots: DiscountSlot[],
): { discount: number; applied: AppliedPromotion[] } {
  let discount = 0;
  const applied: AppliedPromotion[] = [];
  for (const slot of slots) {
    const result = promotionOfSlot(rules, slot);
    discount += result.discount;
    for (const entry of result.applied) {
      const found = applied.find((item) => item.id === entry.id);
      if (found) found.discountAmount += entry.discountAmount;
      else applied.push({ ...entry });
    }
  }
  return { discount: Math.trunc(discount), applied };
}

/** Quy tắc giảm cả ngày: có "%" là phần trăm, không thì là số tiền (bỏ dấu chấm, phẩy) */
export function parseDiscountRule(amount: number, rule: string): number {
  if (rule.includes("%")) return (amount * (Number.parseFloat(rule.replace("%", "")) || 0)) / 100;
  return Number.parseFloat(rule.replace(/[.,]/g, "")) || 0;
}

/** Đặt đủ mọi khung giờ của sân chơi trong một ngày */
export function isFullDay(slots: DiscountSlot[], unitSlotCount: number): boolean {
  if (unitSlotCount === 0) return false;
  const perDay = new Map<string, number>();
  for (const slot of slots) {
    const key = `${slot.unitId}|${slot.date}`;
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  return [...perDay.values()].some((count) => count === unitSlotCount);
}

/** Giảm khi đặt nhiều khung: mức của quy tắc có số khung lớn nhất mà số khung đang đặt đạt tới */
export function bulkDiscount(
  slotCount: number,
  rules: BulkRule[],
  amount: number,
): SystemDiscount | null {
  const matched = rules
    .filter((rule) => slotCount >= rule.slots)
    .sort((a, b) => b.slots - a.slots)[0];
  if (!matched) return null;
  return {
    type: "bulk",
    label: `Đặt ${slotCount} khung giờ`,
    discountAmount: Math.trunc(amount * (matched.discount / 100)),
  };
}
