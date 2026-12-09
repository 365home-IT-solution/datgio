import { Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

type Db = Prisma.TransactionClient;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = (length: number) =>
  Array.from({ length }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

export const referralSettingsBody = z.object({
  enabled: z.boolean(),
  couponType: z.enum(["percentage", "fixed"]),
  /** Thưởng của người được giới thiệu (cấp ngay khi đăng ký) */
  refereeValue: z.number().int().min(1).max(100_000_000),
  /** Thưởng của người giới thiệu (cấp sau đơn đầu tiên đã thanh toán của bạn) */
  referrerValue: z.number().int().min(1).max(100_000_000),
  maxDiscount: z.number().int().min(0).max(100_000_000).nullable(),
  minOrderValue: z.number().int().min(0).max(100_000_000).nullable(),
  validityDays: z.number().int().min(1).max(365),
});
export type ReferralSettingsBody = z.infer<typeof referralSettingsBody>;

export const referralListQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  status: z.enum(["joined", "rewarded"]).optional(),
});

/**
 * Giới thiệu bạn bè (như ZaloOtpController::register/referral và Order::booted của 365sport): mỗi khách có một mã; bạn đăng ký
 * kèm mã thì nhận ngay mã giảm giá riêng; người giới thiệu chỉ nhận mã giảm giá sau khi bạn có đơn đầu tiên thanh toán xong
 * (chặn tạo tài khoản ảo để lấy thưởng). Chương trình tắt mặc định. Mọi lỗi ở đây không làm hỏng đăng ký hay thanh toán.
 */
@Injectable()
export class ReferralService {
  private readonly log = new Logger(ReferralService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Cấu hình hiện tại; chưa có thì tạo bản mặc định (tắt, giảm 10%) như `GeneralSettings` của 365sport */
  private async row() {
    const found = await this.prisma.referral_settings.findFirst({ orderBy: { id: "asc" } });
    if (found) return found;
    const now = new Date();
    return this.prisma.referral_settings.create({
      data: {
        is_enabled: false,
        coupon_type: "percentage",
        coupon_value: 10,
        referrer_coupon_value: 10,
        validity_days: 30,
        created_at: now,
        updated_at: now,
      },
    });
  }

  async settings() {
    const row = await this.row();
    return {
      enabled: row.is_enabled,
      couponType: row.coupon_type === "fixed" ? ("fixed" as const) : ("percentage" as const),
      refereeValue: Number(row.coupon_value),
      referrerValue: Number(row.referrer_coupon_value),
      maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
      minOrderValue: row.min_order_value === null ? null : Number(row.min_order_value),
      validityDays: row.validity_days,
    };
  }

  async saveSettings(body: ReferralSettingsBody) {
    if (body.couponType === "percentage" && (body.refereeValue > 100 || body.referrerValue > 100)) {
      throw apiError(400, "invalid_percent", "Phần trăm giảm không vượt quá 100.");
    }
    const row = await this.row();
    await this.prisma.referral_settings.update({
      where: { id: row.id },
      data: {
        is_enabled: body.enabled,
        coupon_type: body.couponType,
        coupon_value: body.refereeValue,
        referrer_coupon_value: body.referrerValue,
        max_discount: body.maxDiscount || null,
        min_order_value: body.minOrderValue || null,
        validity_days: body.validityDays,
        updated_at: new Date(),
      },
    });
    return this.settings();
  }

  /** Mã giới thiệu của khách (tạo ở lần đầu cần tới) */
  async codeFor(customerId: string): Promise<string> {
    const existing = await this.prisma.referral_codes.findUnique({
      where: { customer_id: customerId },
    });
    if (existing) return existing.code;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const now = new Date();
        const created = await this.prisma.referral_codes.create({
          data: { customer_id: customerId, code: randomCode(6), created_at: now, updated_at: now },
        });
        return created.code;
      } catch (error) {
        // Trùng mã hoặc hai yêu cầu cùng lúc tạo cho một khách: đọc lại, không thì thử mã khác
        const again = await this.prisma.referral_codes.findUnique({
          where: { customer_id: customerId },
        });
        if (again) return again.code;
        if (attempt === 7) throw error;
      }
    }
    throw apiError(500, "referral_code_failed", "Không tạo được mã giới thiệu.");
  }

  /** Mã giảm giá riêng của khách (dùng một lần, mọi sân), tiền tố REF như 365sport */
  private async issueCoupon(
    tx: Db,
    customerId: string,
    kind: "referee" | "referrer",
    cfg: Awaited<ReturnType<ReferralService["row"]>>,
  ) {
    const now = new Date();
    const referee = kind === "referee";
    return tx.court_coupons.create({
      data: {
        code: `REF${randomCode(8)}`,
        name: referee ? "Ưu đãi chào mừng bạn mới" : "Thưởng giới thiệu bạn bè",
        description: referee
          ? "Ưu đãi dành cho khách được giới thiệu tham gia."
          : "Thưởng dành cho khách đã giới thiệu bạn bè đặt sân thành công.",
        type: cfg.coupon_type === "fixed" ? "fixed" : "percentage",
        value: Math.round(Number(referee ? cfg.coupon_value : cfg.referrer_coupon_value)),
        apply_type: "all_courts",
        min_order_value:
          cfg.min_order_value === null ? null : Math.round(Number(cfg.min_order_value)),
        max_discount: cfg.max_discount === null ? null : Math.round(Number(cfg.max_discount)),
        usage_limit: 1,
        used_count: 0,
        start_at: now,
        end_at: new Date(now.getTime() + cfg.validity_days * 86_400_000),
        is_active: true,
        customer_id: customerId,
        created_at: now,
        updated_at: now,
      },
      select: { code: true },
    });
  }

  /**
   * Khách vừa đăng ký kèm mã giới thiệu: ghi nhận và cấp mã chào mừng. Mã sai, chương trình tắt hoặc lỗi thì bỏ qua,
   * không chặn đăng ký (như 365sport).
   */
  async applyOnRegister(refereeId: string, rawCode: string | undefined): Promise<void> {
    const code = rawCode?.trim().toUpperCase();
    if (!code) return;
    try {
      const cfg = await this.row();
      if (!cfg.is_enabled) return;
      const owner = await this.prisma.referral_codes.findUnique({ where: { code } });
      if (!owner || owner.customer_id === refereeId) return;
      await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        await tx.referrals.create({
          data: {
            referrer_id: owner.customer_id,
            referee_id: refereeId,
            code,
            status: "joined",
            created_at: now,
            updated_at: now,
          },
        });
        await this.issueCoupon(tx, refereeId, "referee", cfg);
      });
    } catch (error) {
      this.log.warn(`Không ghi nhận được mã giới thiệu: ${(error as Error).message}`);
    }
  }

  /** Đơn vừa đủ tiền: nếu là đơn đầu tiên của người được giới thiệu thì cấp mã thưởng cho người giới thiệu (một lần) */
  async rewardReferrer(bookingId: bigint): Promise<void> {
    try {
      const booking = await this.prisma.court_bookings.findUnique({
        where: { id: bookingId },
        select: { customer_id: true },
      });
      if (!booking?.customer_id) return;
      const cfg = await this.row();
      if (!cfg.is_enabled) return;
      await this.prisma.$transaction(async (tx) => {
        // Chiếm quyền thưởng bằng cập nhật có điều kiện để hai đơn cùng lúc không thưởng hai lần
        const claimed = await tx.referrals.updateMany({
          where: { referee_id: booking.customer_id as string, status: "joined" },
          data: { status: "rewarded", rewarded_at: new Date(), updated_at: new Date() },
        });
        if (claimed.count === 0) return;
        const referral = await tx.referrals.findUnique({
          where: { referee_id: booking.customer_id as string },
          select: { referrer_id: true },
        });
        if (referral) await this.issueCoupon(tx, referral.referrer_id, "referrer", cfg);
      });
    } catch (error) {
      this.log.warn(
        `Không thưởng được người giới thiệu (đơn ${bookingId}): ${(error as Error).message}`,
      );
    }
  }

  /** Trang giới thiệu của khách: mã, số bạn đã giới thiệu, mức thưởng */
  async mine(customerId: string) {
    const cfg = await this.settings();
    const [code, joined, rewarded] = await Promise.all([
      cfg.enabled
        ? this.codeFor(customerId)
        : this.prisma.referral_codes
            .findUnique({ where: { customer_id: customerId } })
            .then((row) => row?.code ?? null),
      this.prisma.referrals.count({ where: { referrer_id: customerId } }),
      this.prisma.referrals.count({ where: { referrer_id: customerId, status: "rewarded" } }),
    ]);
    return {
      enabled: cfg.enabled,
      code,
      referredCount: joined,
      rewardedCount: rewarded,
      couponType: cfg.couponType,
      refereeValue: cfg.refereeValue,
      referrerValue: cfg.referrerValue,
      validityDays: cfg.validityDays,
    };
  }

  /** Danh sách người được giới thiệu cho admin */
  async adminList(query: z.infer<typeof referralListQuery>) {
    const limit = 20;
    const where: Prisma.referralsWhereInput = query.status ? { status: query.status } : {};
    const [total, rows, rewarded, all] = await Promise.all([
      this.prisma.referrals.count({ where }),
      this.prisma.referrals.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * limit,
        take: limit,
        include: {
          customers_referrals_referrer_idTocustomers: { select: { full_name: true, phone: true } },
          customers_referrals_referee_idTocustomers: { select: { full_name: true, phone: true } },
        },
      }),
      this.prisma.referrals.count({ where: { status: "rewarded" } }),
      this.prisma.referrals.count(),
    ]);
    return {
      total,
      page: query.page,
      limit,
      summary: { all, rewarded },
      items: rows.map((row) => ({
        id: Number(row.id),
        referrerName: row.customers_referrals_referrer_idTocustomers.full_name,
        referrerPhone: row.customers_referrals_referrer_idTocustomers.phone,
        refereeName: row.customers_referrals_referee_idTocustomers.full_name,
        refereePhone: row.customers_referrals_referee_idTocustomers.phone,
        code: row.code,
        status: row.status === "rewarded" ? ("rewarded" as const) : ("joined" as const),
        createdAt: row.created_at?.toISOString() ?? null,
        rewardedAt: row.rewarded_at?.toISOString() ?? null,
      })),
    };
  }
}
