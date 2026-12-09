import { z } from "zod";

/** Mức hoàn tiền mặc định khi chi nhánh chưa cấu hình mốc nào (như `CUSTOMER_CANCEL_REFUND_RATE` của 365sport) */
export const DEFAULT_REFUND_PERCENT = 70;

/** Số mốc tối đa của một chi nhánh và thời gian xa nhất của một mốc (30 ngày) */
export const MAX_TIERS = 10;
export const MAX_TIER_HOURS = 24 * 30;

/** Mốc hoàn tiền: huỷ trước `hoursBefore` giờ (tính tới khung giờ đầu tiên) thì hoàn `refundPercent`% */
export const tierSchema = z.object({
  hoursBefore: z.number().min(0, "Số giờ không được âm.").max(MAX_TIER_HOURS, "Tối đa 720 giờ."),
  refundPercent: z.number().int().min(0, "Từ 0 đến 100%.").max(100, "Từ 0 đến 100%."),
});

/** Danh sách mốc của chi nhánh: tối đa 10 mốc, không trùng số giờ. `null` = dùng mức mặc định. */
export const tiersSchema = z
  .array(tierSchema)
  .max(MAX_TIERS, `Tối đa ${MAX_TIERS} mốc.`)
  .refine((tiers) => new Set(tiers.map((tier) => tier.hoursBefore)).size === tiers.length, {
    message: "Có hai mốc trùng số giờ.",
  });

export type Tier = z.infer<typeof tierSchema>;

/** Đọc cột JSON `cancellation_tiers`; sai dạng hoặc rỗng thì coi như chưa cấu hình (`null`) */
export function readTiers(value: unknown): Tier[] | null {
  const parsed = tiersSchema.safeParse(value);
  return parsed.success && parsed.data.length > 0 ? parsed.data : null;
}

/**
 * Phần trăm hoàn tiền nếu huỷ khi còn `hoursLeft` giờ tới khung giờ đầu tiên. Chọn mốc có `hoursBefore` LỚN NHẤT mà
 * thời gian còn lại vẫn >= `hoursBefore`; huỷ muộn hơn mọi mốc thì hoàn 0%. Chưa cấu hình mốc thì dùng mức mặc định.
 */
export function refundPercentFor(tiers: Tier[] | null, hoursLeft: number): number {
  if (!tiers || tiers.length === 0) return DEFAULT_REFUND_PERCENT;
  let best: Tier | null = null;
  for (const tier of tiers) {
    if (hoursLeft >= tier.hoursBefore && (best === null || tier.hoursBefore > best.hoursBefore)) {
      best = tier;
    }
  }
  return best ? Math.max(0, Math.min(100, best.refundPercent)) : 0;
}

/** Số tiền hoàn = số đã thu × phần trăm hoàn, làm tròn đến đồng */
export const refundAmountFor = (paid: number, percent: number): number =>
  Math.round((paid * percent) / 100);
