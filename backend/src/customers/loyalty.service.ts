import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Như `config/loyalty.php` của 365sport */
export const LOYALTY = {
  /** Cứ chi bấy nhiêu đồng (đơn đủ tiền) thì được 1 điểm */
  earnVndPerPoint: 10_000,
  /** 1 điểm đổi được bấy nhiêu đồng giảm giá */
  pointValueVnd: 100,
  /** Số điểm tối thiểu mỗi lần đổi */
  minRedeemPoints: 100,
  /** Mã giảm giá sinh ra khi đổi điểm có hạn bấy nhiêu ngày */
  couponDays: 30,
} as const;

type Db = Prisma.TransactionClient;

const COUPON_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = (length: number) =>
  Array.from(
    { length },
    () => COUPON_ALPHABET[Math.floor(Math.random() * COUPON_ALPHABET.length)],
  ).join("");

/**
 * Điểm thưởng (như LoyaltyService của 365sport): tích khi đơn đủ tiền, thu hồi khi đơn bị huỷ, đổi sang mã giảm giá RIÊNG của
 * khách, admin chỉnh tay. Mọi thay đổi số dư đi qua `apply()` và khoá dòng khách trong transaction để hai yêu cầu cùng lúc
 * không làm lệch số dư.
 */
@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}

  pointsForAmount(amount: number): number {
    return Math.floor(Math.max(0, amount) / LOYALTY.earnVndPerPoint);
  }

  /** Tích điểm cho đơn đủ tiền. Mỗi đơn chỉ tích một lần, kể cả khi hàm chạy lại. */
  async earnForBooking(bookingId: bigint): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const booking = await tx.court_bookings.findUnique({
        where: { id: bookingId },
        select: { code: true, customer_id: true, total_amount: true },
      });
      if (!booking?.customer_id) return;
      const points = this.pointsForAmount(Number(booking.total_amount));
      if (points <= 0) return;
      const locked = await this.lock(tx, booking.customer_id);
      if (locked === null || (await this.netEarned(tx, bookingId)) > 0) return;
      await this.apply(tx, booking.customer_id, locked, "earn", points, {
        booking_id: bookingId,
        note: `Tích điểm đơn ${booking.code}`,
      });
    });
  }

  /** Thu hồi phần điểm đã tích của đơn bị huỷ; không làm số dư âm (thu hồi tối đa bằng số dư hiện có) */
  async revokeForBooking(bookingId: bigint): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const booking = await tx.court_bookings.findUnique({
        where: { id: bookingId },
        select: { code: true, customer_id: true },
      });
      if (!booking?.customer_id) return;
      const locked = await this.lock(tx, booking.customer_id);
      const earned = await this.netEarned(tx, bookingId);
      if (locked === null || earned <= 0) return;
      const take = Math.min(earned, locked);
      if (take <= 0) return;
      await this.apply(tx, booking.customer_id, locked, "revoke", -take, {
        booking_id: bookingId,
        note: `Thu hồi điểm đơn ${booking.code}`,
      });
    });
  }

  /** Đổi điểm lấy mã giảm giá cố định, chỉ chủ tài khoản dùng được, dùng một lần */
  async redeem(customerId: string, points: number) {
    if (points < LOYALTY.minRedeemPoints) {
      throw apiError(
        400,
        "points_too_low",
        `Mỗi lần đổi tối thiểu ${LOYALTY.minRedeemPoints} điểm.`,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const balance = await this.lock(tx, customerId);
      if (balance === null || balance < points) {
        throw apiError(400, "not_enough_points", "Bạn không đủ điểm để đổi.");
      }
      const now = new Date();
      const coupon = await tx.court_coupons.create({
        data: {
          code: `DIEM${randomCode(8)}`,
          name: `Đổi ${points} điểm thưởng`,
          description: "Mã tạo từ điểm thưởng",
          type: "fixed",
          value: points * LOYALTY.pointValueVnd,
          apply_type: "all_courts",
          usage_limit: 1,
          used_count: 0,
          start_at: now,
          end_at: new Date(now.getTime() + LOYALTY.couponDays * 86_400_000),
          is_active: true,
          customer_id: customerId,
          created_at: now,
          updated_at: now,
        },
        select: { code: true, value: true, end_at: true },
      });
      await this.apply(tx, customerId, balance, "redeem", -points, {
        coupon_code: coupon.code,
        note: `Đổi điểm lấy mã ${coupon.code}`,
      });
      return {
        code: coupon.code,
        value: Number(coupon.value),
        expiresAt: coupon.end_at?.toISOString() ?? null,
        balance: balance - points,
      };
    });
  }

  /** Admin cộng hoặc trừ điểm thủ công. Trừ không vượt quá số dư. */
  async adjust(customerId: string, points: number, note: string, adminId: string) {
    if (points === 0) throw apiError(400, "points_zero", "Số điểm phải khác 0.");
    return this.prisma.$transaction(async (tx) => {
      const balance = await this.lock(tx, customerId);
      if (balance === null) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");
      if (points < 0 && balance < -points) {
        throw apiError(400, "not_enough_points", "Không trừ quá số điểm khách đang có.");
      }
      await this.apply(tx, customerId, balance, "adjust", points, {
        note: note.slice(0, 255),
        created_by: adminId,
      });
      return { balance: Math.max(0, balance + points) };
    });
  }

  /** Số dư và các giao dịch gần đây của một khách */
  async wallet(customerId: string, limit = 30) {
    const [customer, rows] = await Promise.all([
      this.prisma.customers.findFirst({
        where: { id: customerId, deleted_at: null },
        select: {
          loyalty_points: true,
          total_spending: true,
          membership_tiers: { select: { id: true, name: true, color: true, min_spending: true } },
        },
      }),
      this.prisma.loyalty_transactions.findMany({
        where: { customer_id: customerId },
        orderBy: { id: "desc" },
        take: limit,
      }),
    ]);
    if (!customer) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");
    // Hạng thành viên và tiến độ lên hạng kế tiếp (hạng có ngưỡng chi tiêu cao hơn mức hiện tại)
    const spending = Number(customer.total_spending);
    const tier = customer.membership_tiers;
    const next = await this.prisma.membership_tiers.findFirst({
      where: { min_spending: { gt: Math.max(spending, Number(tier?.min_spending ?? 0)) } },
      orderBy: { min_spending: "asc" },
      select: { name: true, color: true, min_spending: true },
    });
    return {
      balance: customer.loyalty_points,
      membership: {
        tier: tier ? { name: tier.name, color: tier.color } : null,
        totalSpending: spending,
        next: next
          ? {
              name: next.name,
              color: next.color,
              minSpending: Number(next.min_spending),
              remaining: Math.max(0, Number(next.min_spending) - spending),
            }
          : null,
      },
      rules: {
        earnVndPerPoint: LOYALTY.earnVndPerPoint,
        pointValueVnd: LOYALTY.pointValueVnd,
        minRedeemPoints: LOYALTY.minRedeemPoints,
        couponDays: LOYALTY.couponDays,
      },
      transactions: rows.map((row) => ({
        id: Number(row.id),
        type: row.type,
        points: row.points,
        balanceAfter: row.balance_after,
        couponCode: row.coupon_code,
        note: row.note,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }

  /** Khoá dòng khách rồi trả số dư hiện tại (null nếu không có khách) */
  private async lock(tx: Db, customerId: string): Promise<number | null> {
    const rows = await tx.$queryRaw<
      { loyalty_points: number }[]
    >`select loyalty_points from customers where id = ${customerId}::uuid and deleted_at is null for update`;
    return rows[0]?.loyalty_points ?? null;
  }

  /** Điểm đã tích cho đơn trừ phần đã thu hồi */
  private async netEarned(tx: Db, bookingId: bigint): Promise<number> {
    const sum = await tx.loyalty_transactions.aggregate({
      where: { booking_id: bookingId, type: { in: ["earn", "revoke"] } },
      _sum: { points: true },
    });
    return sum._sum.points ?? 0;
  }

  private async apply(
    tx: Db,
    customerId: string,
    balance: number,
    type: "earn" | "revoke" | "redeem" | "adjust",
    points: number,
    extra: {
      booking_id?: bigint;
      coupon_code?: string;
      note?: string;
      created_by?: string;
    },
  ) {
    const next = Math.max(0, balance + points);
    await tx.customers.update({
      where: { id: customerId },
      data: { loyalty_points: next, updated_at: new Date() },
    });
    await tx.loyalty_transactions.create({
      data: { customer_id: customerId, type, points, balance_after: next, ...extra },
    });
  }
}
