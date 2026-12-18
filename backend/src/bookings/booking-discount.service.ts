import { Injectable } from "@nestjs/common";
import { normalizePhone } from "../auth/credentials.js";
import { IntegrationSettingsService } from "../integrations/integration-settings.service.js";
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
  promotionOfSlot,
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
    private readonly settings: IntegrationSettingsService,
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

  /**
   * Khoản giảm của khuyến mãi cho từng khung giờ của từng ngày (khoá `sânChơi|khung|ngày`), chỉ gồm khung đang được giảm.
   * Dùng để hiện giá thật và viền "đang giảm giá" trên lưới giờ; cùng hàm tính với lúc báo giá nên con số khớp tiền đơn.
   */
  async promotionDiscounts(partnerId: string | null, slots: DiscountSlot[]) {
    const result = new Map<string, number>();
    if (slots.length === 0) return result;
    const rules = await this.promotionRules(slots, partnerId);
    for (const slot of slots) {
      const forSlot = rules.get(`${slot.unitId}|${slot.timeSlotId}`);
      if (!forSlot) continue;
      const { discount } = promotionOfSlot(forSlot, slot);
      if (discount > 0) result.set(`${slot.unitId}|${slot.timeSlotId}|${slot.date}`, discount);
    }
    return result;
  }

  /**
   * Giảm giá khách quen (như `getLoyaltyDiscountRate` của 365sport): khách đã có 1 đơn thanh toán thì đơn này hưởng mức
   * "thứ 2", đã có từ 2 đơn trở lên thì mức "thứ 3 trở đi"; đếm theo số điện thoại. Đối tác ghi đè được bật/tắt và hai
   * mức; chưa ghi đè thì theo cài đặt chung (mặc định tắt). Sân không thuộc đối tác nào thì không có giảm giá này.
   */
  private async loyaltyDiscount(
    partnerId: string | null,
    buyerPhone: string | null | undefined,
    amount: number,
  ): Promise<SystemDiscount | null> {
    const phone = buyerPhone ? normalizePhone(buyerPhone) : null;
    if (!partnerId || !phone || amount <= 0) return null;
    const partner = await this.prisma.partners.findUnique({
      where: { id: partnerId },
      select: {
        loyalty_discount_enabled: true,
        loyalty_discount_rate_2nd_order: true,
        loyalty_discount_rate_3rd_plus: true,
      },
    });
    if (!partner) return null;
    const enabled =
      partner.loyalty_discount_enabled ?? this.settings.get("LOYALTY_DISCOUNT_ENABLED") === "true";
    if (!enabled) return null;
    const rate = (own: unknown, key: string) =>
      own !== null && own !== undefined ? Number(own) : Number(this.settings.get(key) ?? 0) || 0;
    const rate2nd = rate(
      partner.loyalty_discount_rate_2nd_order,
      "LOYALTY_DISCOUNT_RATE_2ND_ORDER",
    );
    const rate3rd = rate(partner.loyalty_discount_rate_3rd_plus, "LOYALTY_DISCOUNT_RATE_3RD_PLUS");
    if (rate2nd <= 0 && rate3rd <= 0) return null;
    const paid = await this.prisma.court_bookings.count({
      where: { buyer_phone: phone, status: { in: ["confirmed", "completed"] } },
    });
    const percent = paid === 1 ? rate2nd : paid >= 2 ? rate3rd : 0;
    const discount = Math.trunc((amount * Math.min(100, Math.max(0, percent))) / 100);
    return discount > 0
      ? { type: "loyalty", label: "Giảm giá khách quen", discountAmount: discount }
      : null;
  }

  async compute(args: {
    courtId: bigint;
    partnerId: string | null;
    slots: DiscountSlot[];
    couponCodes: string[] | undefined;
    customerId: string | null;
    /** Số điện thoại người đặt, để tính giảm giá khách quen */
    buyerPhone?: string | null;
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

    // Như 365sport: không áp dụng cho đơn đặt cả ngày; tính trên giá sau khuyến mãi và giảm theo số khung, trước mã giảm giá
    if (!system.some((item) => item.type === "full_booking")) {
      const loyalty = await this.loyaltyDiscount(
        args.partnerId,
        args.buyerPhone,
        Math.max(0, subtotal - promotionDiscount - systemDiscount),
      );
      if (loyalty) {
        systemDiscount += loyalty.discountAmount;
        system.push(loyalty);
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
