import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  type AppliedPromotion,
  type BulkRule,
  type DiscountSlot,
  type PromotionRule,
  type SystemDiscount,
  bulkDiscount,
  bulkRulesSchema,
  isFullDay,
  parseDiscountRule,
  sumPromotions,
} from "./booking-discounts.js";
import { type AppliedCoupon, CourtCouponsService } from "./court-coupons.service.js";

/** Các khoản giảm của một đơn, theo thứ tự áp dụng */
export type OrderPricing = {
  /** Tổng giá khung giờ trước khi giảm */
  subtotal: number;
  promotionDiscount: number;
  systemDiscount: number;
  couponDiscount: number;
  /** Số tiền khách phải trả cho các khung giờ sau mọi khoản giảm */
  total: number;
  promotions: AppliedPromotion[];
  system: SystemDiscount[];
  coupons: AppliedCoupon[];
};

const stringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const text =
          typeof item === "string"
            ? item
            : item && typeof item === "object" && "date" in item
              ? String((item as { date: unknown }).date)
              : "";
        return text ? [text.slice(0, 10)] : [];
      })
    : [];

/**
 * Tính tiền của đơn đặt sân: khuyến mãi theo khung giờ, giảm cả ngày hoặc giảm theo số khung của từng sân chơi, rồi mã
 * giảm giá (như `BookingController` của 365sport). Dùng chung cho báo giá và tạo đơn để hai con số luôn khớp.
 */
@Injectable()
export class BookingDiscountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly coupons: CourtCouponsService,
  ) {}

  private async promotionRules(slots: DiscountSlot[], partnerId: string | null) {
    const links = await this.prisma.court_promotion_slots.findMany({
      where: {
        unit_id: { in: [...new Set(slots.map((slot) => slot.unitId))] },
        time_slot_id: { in: [...new Set(slots.map((slot) => slot.timeSlotId))] },
        court_promotions: {
          is_active: true,
          OR: [{ partner_id: null }, ...(partnerId ? [{ partner_id: partnerId }] : [])],
        },
      },
      include: { court_promotions: true },
    });
    const byLink = new Map<string, PromotionRule[]>();
    for (const link of links) {
      const row = link.court_promotions;
      const rule: PromotionRule = {
        id: Number(row.id),
        name: row.label_client || row.name,
        type: row.type as PromotionRule["type"],
        value: Number(row.value),
        startAt: row.start_at,
        endAt: row.end_at,
        days: Array.isArray(row.applicable_days_of_week)
          ? row.applicable_days_of_week.map(Number)
          : [],
        excludedDates: stringList(row.excluded_dates),
        timeRanges: Array.isArray(row.applicable_time_slots)
          ? (row.applicable_time_slots as { start?: string; end?: string }[]).map((range) => ({
              start: String(range.start ?? "").slice(0, 5),
              end: String(range.end ?? "").slice(0, 5),
            }))
          : [],
      };
      const key = `${link.unit_id}|${link.time_slot_id}`;
      byLink.set(key, [...(byLink.get(key) ?? []), rule]);
    }
    return byLink;
  }

  async compute(args: {
    courtId: bigint;
    partnerId: string | null;
    slots: DiscountSlot[];
    couponCodes: string[] | undefined;
    customerId: string | null;
  }): Promise<OrderPricing> {
    const { slots } = args;
    const subtotal = slots.reduce((sum, slot) => sum + slot.price, 0);
    const unitIds = [...new Set(slots.map((slot) => slot.unitId))];
    const units = await this.prisma.court_units.findMany({
      where: { id: { in: unitIds } },
      select: {
        id: true,
        full_booking_discount: true,
        bulk_discount_rules: true,
        _count: { select: { court_unit_slots: true } },
      },
    });
    const rules = await this.promotionRules(slots, args.partnerId);

    let promotionDiscount = 0;
    let systemDiscount = 0;
    const promotions: AppliedPromotion[] = [];
    const system: SystemDiscount[] = [];

    for (const unit of units) {
      const group = slots.filter((slot) => slot.unitId === unit.id);
      const base = group.reduce((sum, slot) => sum + slot.price, 0);
      const fullRule = unit.full_booking_discount?.trim();
      if (fullRule && isFullDay(group, unit._count.court_unit_slots)) {
        const discount = Math.trunc(parseDiscountRule(base, fullRule));
        systemDiscount += discount;
        system.push({ type: "full_booking", label: "Đặt cả ngày", discountAmount: discount });
        continue;
      }
      // Mỗi khung chỉ chịu các khuyến mãi gắn đúng sân chơi và khung giờ đó
      let groupPromo = 0;
      for (const slot of group) {
        const forSlot = rules.get(`${slot.unitId}|${slot.timeSlotId}`) ?? [];
        if (forSlot.length === 0) continue;
        const result = sumPromotions(forSlot, [slot]);
        groupPromo += result.discount;
        for (const entry of result.applied) {
          const found = promotions.find((item) => item.id === entry.id);
          if (found) found.discountAmount += entry.discountAmount;
          else promotions.push({ ...entry });
        }
      }
      promotionDiscount += groupPromo;
      const parsed = bulkRulesSchema.safeParse(unit.bulk_discount_rules ?? []);
      const bulk = parsed.success
        ? bulkDiscount(group.length, parsed.data as BulkRule[], base - groupPromo)
        : null;
      if (bulk) {
        systemDiscount += bulk.discountAmount;
        system.push(bulk);
      }
    }

    const couponBase = Math.max(0, subtotal - promotionDiscount - systemDiscount);
    const coupon = await this.coupons.apply(args.couponCodes, {
      courtId: args.courtId,
      timeSlotIds: slots.map((slot) => slot.timeSlotId),
      customerId: args.customerId,
      amount: couponBase,
    });
    return {
      subtotal,
      promotionDiscount,
      systemDiscount,
      couponDiscount: coupon.discount,
      total: Math.max(0, couponBase - coupon.discount),
      promotions,
      system,
      coupons: coupon.applied,
    };
  }
}
