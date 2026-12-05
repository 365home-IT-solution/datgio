import { Injectable, Logger } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { LoyaltyService } from "./loyalty.service.js";
import { ReferralService } from "./referral.service.js";
import type { TierBody } from "./membership.schemas.js";

type Db = Prisma.TransactionClient;
type TierRow = Prisma.membership_tiersGetPayload<object>;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = (length: number) =>
  Array.from(
    { length },
    () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)],
  ).join("");

/** Chữ không dấu, thường, nối bằng gạch ngang: dùng làm slug và tiền tố mã chào mừng */
const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toDto = (row: TierRow, customers = 0, couponIds: number[] = []) => ({
  id: Number(row.id),
  name: row.name,
  description: row.description,
  color: row.color,
  sortOrder: Number(row.sort_order),
  minSpending: Number(row.min_spending),
  welcomeCoupon: {
    prefix: row.welcome_coupon_prefix,
    type: row.welcome_coupon_type as "percentage" | "fixed",
    value: Number(row.welcome_coupon_value),
    days: Number(row.welcome_coupon_days),
    usageLimit:
      row.welcome_coupon_usage_limit === null ? null : Number(row.welcome_coupon_usage_limit),
  },
  isActive: row.is_active,
  customers,
  couponIds,
});

/**
 * Hạng thành viên (như MembershipService của 365sport): khách mới vào hạng thấp nhất (min_spending = 0) kèm mã chào mừng; mỗi
 * đơn đủ tiền cộng vào tổng chi tiêu và tự lên hạng; đơn bị huỷ trừ lại và tính lại hạng; admin gán tay.
 */
@Injectable()
export class MembershipService {
  private readonly log = new Logger(MembershipService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly loyalty: LoyaltyService,
    private readonly referral: ReferralService,
  ) {}

  /* ---------- Quản lý hạng (admin) ---------- */

  async list() {
    const [rows, counts, attached] = await Promise.all([
      this.prisma.membership_tiers.findMany({
        orderBy: [{ sort_order: "asc" }, { min_spending: "asc" }],
      }),
      this.prisma.customers.groupBy({
        by: ["membership_tier_id"],
        where: { deleted_at: null, membership_tier_id: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.court_membership_tier_coupons.findMany({ orderBy: { coupon_id: "asc" } }),
    ]);
    const byTier = new Map(
      counts.map((item) => [Number(item.membership_tier_id), item._count._all]),
    );
    const couponsByTier = new Map<number, number[]>();
    for (const link of attached) {
      const key = Number(link.tier_id);
      couponsByTier.set(key, [...(couponsByTier.get(key) ?? []), Number(link.coupon_id)]);
    }
    return rows.map((row) =>
      toDto(row, byTier.get(Number(row.id)) ?? 0, couponsByTier.get(Number(row.id)) ?? []),
    );
  }

  async save(id: number | null, body: TierBody) {
    const now = new Date();
    const data = {
      name: body.name,
      description: body.description ?? null,
      color: body.color,
      sort_order: body.sortOrder,
      min_spending: body.minSpending,
      welcome_coupon_prefix: body.welcomeCoupon.prefix?.toUpperCase() || null,
      welcome_coupon_type: body.welcomeCoupon.type,
      welcome_coupon_value: body.welcomeCoupon.value,
      welcome_coupon_days: body.welcomeCoupon.days,
      welcome_coupon_usage_limit: body.welcomeCoupon.usageLimit,
      is_active: body.isActive,
      updated_at: now,
    };
    const slug = slugify(body.name) || `hang-${Date.now()}`;
    const clash = await this.prisma.membership_tiers.findFirst({
      where: { slug, ...(id !== null && { id: { not: BigInt(id) } }) },
      select: { id: true },
    });
    if (clash) throw apiError(409, "tier_exists", "Đã có hạng trùng tên này.");
    const couponIds = [...new Set(body.couponIds)];
    if (couponIds.length > 0) {
      const found = await this.prisma.court_coupons.count({
        where: { id: { in: couponIds.map(BigInt) } },
      });
      if (found !== couponIds.length) {
        throw apiError(422, "coupon_not_found", "Có mã giảm giá đã chọn không còn tồn tại.");
      }
    }
    if (id === null) {
      const row = await this.prisma.membership_tiers.create({
        data: { ...data, slug, created_at: now },
      });
      await this.syncTierCoupons(row.id, couponIds);
      return toDto(row, 0, couponIds);
    }
    const found = await this.prisma.membership_tiers.findUnique({ where: { id: BigInt(id) } });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy hạng thành viên.");
    const row = await this.prisma.membership_tiers.update({
      where: { id: BigInt(id) },
      data: { ...data, slug },
    });
    await this.syncTierCoupons(row.id, couponIds);
    return toDto(row, 0, couponIds);
  }

  /**
   * Đặt lại danh sách mã gắn với hạng rồi phát các mã đó cho mọi khách đang giữ hạng (kể cả khách có từ trước), như
   * `distributeTierCoupons` của 365sport. Gỡ mã khỏi hạng không thu hồi mã đã phát.
   */
  private async syncTierCoupons(tierId: bigint, couponIds: number[]) {
    const ids = couponIds.map(BigInt);
    await this.prisma.$transaction([
      this.prisma.court_membership_tier_coupons.deleteMany({
        where: { tier_id: tierId, coupon_id: { notIn: ids } },
      }),
      this.prisma.court_membership_tier_coupons.createMany({
        data: ids.map((coupon_id) => ({ tier_id: tierId, coupon_id })),
        skipDuplicates: true,
      }),
    ]);
    if (ids.length === 0) return;
    const now = new Date();
    let cursor: string | undefined;
    for (;;) {
      const holders = await this.prisma.customers.findMany({
        where: { membership_tier_id: tierId, deleted_at: null },
        select: { id: true },
        orderBy: { id: "asc" },
        take: 500,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      });
      if (holders.length === 0) break;
      await this.prisma.court_coupon_customers.createMany({
        data: holders.flatMap((holder) =>
          ids.map((coupon_id) => ({ coupon_id, customer_id: holder.id, assigned_at: now })),
        ),
        skipDuplicates: true,
      });
      cursor = holders[holders.length - 1]?.id;
      if (holders.length < 500) break;
    }
  }

  /** Phát các mã gắn với hạng cho một khách vừa vào hạng đó */
  private async grantTierCoupons(tx: Db, customerId: string, tierId: bigint) {
    const links = await tx.court_membership_tier_coupons.findMany({
      where: { tier_id: tierId },
      select: { coupon_id: true },
    });
    if (links.length === 0) return;
    const now = new Date();
    await tx.court_coupon_customers.createMany({
      data: links.map((link) => ({
        coupon_id: link.coupon_id,
        customer_id: customerId,
        assigned_at: now,
      })),
      skipDuplicates: true,
    });
  }

  async remove(id: number) {
    const held = await this.prisma.customers.count({
      where: { membership_tier_id: BigInt(id), deleted_at: null },
    });
    if (held > 0) {
      throw apiError(
        409,
        "tier_in_use",
        `Còn ${held} khách đang giữ hạng này. Hãy chuyển họ sang hạng khác trước khi xoá.`,
      );
    }
    const result = await this.prisma.membership_tiers.deleteMany({ where: { id: BigInt(id) } });
    if (result.count === 0) throw apiError(404, "not_found", "Không tìm thấy hạng thành viên.");
    return { ok: true };
  }

  /** Nhật ký đổi hạng của một khách */
  async logs(customerId: string) {
    const rows = await this.prisma.customer_membership_logs.findMany({
      where: { customer_id: customerId },
      orderBy: { id: "desc" },
      take: 30,
      include: {
        membership_tiers_customer_membership_logs_from_tier_idTomembership_tiers: {
          select: { name: true },
        },
        membership_tiers_customer_membership_logs_to_tier_idTomembership_tiers: {
          select: { name: true },
        },
      },
    });
    return rows.map((row) => ({
      id: Number(row.id),
      from:
        row.membership_tiers_customer_membership_logs_from_tier_idTomembership_tiers?.name ?? null,
      to: row.membership_tiers_customer_membership_logs_to_tier_idTomembership_tiers.name,
      reason: row.reason,
      spendingAtChange: Number(row.spending_at_change),
      createdAt: row.created_at?.toISOString() ?? null,
    }));
  }

  /* ---------- Luồng tự động ---------- */

  /** Khách vừa đăng ký: vào hạng thấp nhất (min_spending = 0) và nhận mã chào mừng. Lỗi không làm hỏng việc đăng ký. */
  async assignWelcomeTier(customerId: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customers.findUnique({
          where: { id: customerId },
          select: { membership_tier_id: true },
        });
        if (!customer || customer.membership_tier_id !== null) return;
        const tier = await tx.membership_tiers.findFirst({
          where: { is_active: true, min_spending: 0 },
          orderBy: { sort_order: "asc" },
        });
        if (!tier) return;
        const now = new Date();
        await tx.customers.update({
          where: { id: customerId },
          data: { membership_tier_id: tier.id, welcome_coupon_sent_at: now, updated_at: now },
        });
        await this.logChange(tx, customerId, null, tier.id, "registration", 0);
        await this.issueTierCoupon(tx, customerId, tier);
        await this.grantTierCoupons(tx, customerId, tier.id);
      });
    } catch (error) {
      this.log.warn(`Không gán được hạng chào mừng: ${(error as Error).message}`);
    }
  }

  /**
   * Khách vừa đăng ký (số điện thoại đã xác thực OTP): nhận lại các đơn đặt sân đã đặt như khách vãng lai bằng đúng số này
   * (như `AccountPage::phoneQuery` và liên kết `guest_customers` theo số điện thoại của 365sport). Nhờ đó khách thấy, huỷ,
   * xuất hoá đơn được các đơn cũ, và đơn đã đủ cọc được cộng vào chi tiêu để tính hạng. Lỗi không làm hỏng việc đăng ký.
   */
  async claimGuestData(customerId: string, phone: string): Promise<void> {
    try {
      await this.prisma.guest_customers.updateMany({
        where: { phone, customer_id: null },
        data: { customer_id: customerId, updated_at: new Date() },
      });
      const rows = await this.prisma.court_bookings.findMany({
        where: { buyer_phone: phone, customer_id: null },
        select: { id: true, status: true },
      });
      if (rows.length === 0) return;
      await this.prisma.court_bookings.updateMany({
        where: { id: { in: rows.map((row) => row.id) }, customer_id: null },
        data: { customer_id: customerId },
      });
      for (const row of rows) {
        if (row.status === "confirmed" || row.status === "completed") {
          await this.addSpendingForBooking(row.id);
        }
      }
    } catch (error) {
      this.log.warn(`Không liên kết được đơn vãng lai: ${(error as Error).message}`);
    }
  }

  /**
   * Đơn vừa đủ tiền: cộng vào tổng chi tiêu rồi tính lại hạng. Cột `spending_counted_at` bảo đảm mỗi đơn chỉ cộng một lần
   * dù hàm chạy lại. Lỗi không làm hỏng việc xác nhận thanh toán.
   */
  async addSpendingForBooking(bookingId: bigint): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const booking = await tx.court_bookings.findUnique({
          where: { id: bookingId },
          select: { customer_id: true, total_amount: true },
        });
        if (!booking?.customer_id || Number(booking.total_amount) <= 0) return;
        const claimed = await tx.court_bookings.updateMany({
          where: { id: bookingId, spending_counted_at: null },
          data: { spending_counted_at: new Date() },
        });
        if (claimed.count === 0) return;
        await tx.customers.update({
          where: { id: booking.customer_id },
          data: { total_spending: { increment: Number(booking.total_amount) } },
        });
        await this.recalculate(tx, booking.customer_id);
      });
    } catch (error) {
      this.log.warn(`Không cộng được chi tiêu cho đơn ${bookingId}: ${(error as Error).message}`);
    }
  }

  /** Đơn bị huỷ sau khi đã tính chi tiêu: trừ lại (không âm) và tính lại hạng */
  async removeSpendingForBooking(bookingId: bigint): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const booking = await tx.court_bookings.findUnique({
          where: { id: bookingId },
          select: { customer_id: true, total_amount: true },
        });
        if (!booking?.customer_id) return;
        const released = await tx.court_bookings.updateMany({
          where: { id: bookingId, spending_counted_at: { not: null } },
          data: { spending_counted_at: null },
        });
        if (released.count === 0) return;
        await tx.$executeRaw`update customers set total_spending = greatest(total_spending - ${Number(booking.total_amount)}, 0) where id = ${booking.customer_id}::uuid`;
        await this.recalculate(tx, booking.customer_id);
      });
    } catch (error) {
      this.log.warn(`Không trừ được chi tiêu cho đơn ${bookingId}: ${(error as Error).message}`);
    }
  }

  /** Đơn vừa đủ tiền: cộng chi tiêu (tự lên hạng) và tích điểm. Như OrderObserver của 365sport, lỗi không làm hỏng thanh toán. */
  async onBookingPaid(bookingId: bigint): Promise<void> {
    await this.addSpendingForBooking(bookingId);
    await this.loyalty.earnForBooking(bookingId).catch((error: Error) => {
      this.log.warn(`Không tích được điểm cho đơn ${bookingId}: ${error.message}`);
    });
    await this.referral.rewardReferrer(bookingId);
  }

  /** Đơn bị huỷ: thu hồi điểm và trừ chi tiêu (những phần đã tính trước đó) */
  async onBookingCancelled(bookingId: bigint): Promise<void> {
    await this.loyalty.revokeForBooking(bookingId).catch((error: Error) => {
      this.log.warn(`Không thu hồi được điểm của đơn ${bookingId}: ${error.message}`);
    });
    await this.removeSpendingForBooking(bookingId);
  }

  /** Admin gán hạng tay: ghi nhật ký rồi phát mã của hạng đó */
  async assignManually(customerId: string, tierId: number) {
    const tier = await this.prisma.membership_tiers.findUnique({ where: { id: BigInt(tierId) } });
    if (!tier) throw apiError(404, "not_found", "Không tìm thấy hạng thành viên.");
    await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customers.findFirst({
        where: { id: customerId, deleted_at: null },
        select: { membership_tier_id: true, total_spending: true },
      });
      if (!customer) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");
      if (customer.membership_tier_id === tier.id) return;
      await tx.customers.update({
        where: { id: customerId },
        data: { membership_tier_id: tier.id, updated_at: new Date() },
      });
      await this.logChange(
        tx,
        customerId,
        customer.membership_tier_id,
        tier.id,
        "manual",
        Number(customer.total_spending),
      );
      await this.issueTierCoupon(tx, customerId, tier);
      await this.grantTierCoupons(tx, customerId, tier.id);
    });
    return { ok: true };
  }

  /** Tính lại hạng theo tổng chi tiêu; đổi hạng thì ghi nhật ký và phát mã của hạng mới (kể cả khi tụt hạng, như bản cũ) */
  private async recalculate(tx: Db, customerId: string) {
    const customer = await tx.customers.findUnique({
      where: { id: customerId },
      select: { total_spending: true, membership_tier_id: true },
    });
    if (!customer) return;
    const spending = Number(customer.total_spending);
    const target = await tx.membership_tiers.findFirst({
      where: { is_active: true, min_spending: { lte: spending } },
      orderBy: { min_spending: "desc" },
    });
    if (!target || target.id === customer.membership_tier_id) return;
    await tx.customers.update({
      where: { id: customerId },
      data: { membership_tier_id: target.id, updated_at: new Date() },
    });
    await this.logChange(
      tx,
      customerId,
      customer.membership_tier_id,
      target.id,
      "spending_upgrade",
      spending,
    );
    await this.issueTierCoupon(tx, customerId, target);
    await this.grantTierCoupons(tx, customerId, target.id);
  }

  private async logChange(
    tx: Db,
    customerId: string,
    from: bigint | null,
    to: bigint,
    reason: "registration" | "spending_upgrade" | "manual",
    spending: number,
  ) {
    const now = new Date();
    await tx.customer_membership_logs.create({
      data: {
        customer_id: customerId,
        from_tier_id: from,
        to_tier_id: to,
        reason,
        spending_at_change: spending,
        created_at: now,
        updated_at: now,
      },
    });
  }

  /** Mã giảm giá riêng cho khách theo cấu hình của hạng (không cấu hình giá trị thì không phát) */
  private async issueTierCoupon(tx: Db, customerId: string, tier: TierRow) {
    const value = Math.round(Number(tier.welcome_coupon_value));
    if (value <= 0) return;
    const customer = await tx.customers.findUnique({
      where: { id: customerId },
      select: { full_name: true },
    });
    const prefix = (
      tier.welcome_coupon_prefix || slugify(tier.name).replace(/-/g, "")
    ).toUpperCase();
    const now = new Date();
    const days = Number(tier.welcome_coupon_days);
    await tx.court_coupons.create({
      data: {
        code: `${prefix}${randomCode(6)}`.slice(0, 50),
        name: `Ưu đãi hạng ${tier.name}${customer?.full_name ? ` - ${customer.full_name}` : ""}`.slice(
          0,
          255,
        ),
        description: `Mã tự động cấp khi đạt hạng ${tier.name}`,
        type: tier.welcome_coupon_type,
        value: tier.welcome_coupon_type === "percentage" ? Math.min(value, 100) : value,
        apply_type: "all_courts",
        usage_limit:
          tier.welcome_coupon_usage_limit === null ? null : Number(tier.welcome_coupon_usage_limit),
        used_count: 0,
        start_at: now,
        end_at: days > 0 ? new Date(now.getTime() + days * 86_400_000) : null,
        is_active: true,
        customer_id: customerId,
        created_at: now,
        updated_at: now,
      },
    });
  }
}
