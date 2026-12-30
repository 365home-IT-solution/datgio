import { NotificationsService } from "../notifications/notifications.service.js";
import { randomInt, randomUUID } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";
import { type TransferProvider, transferRef, vietQrUrl } from "../bookings/payment-transfer.js";
import {
  amountFor,
  featuresOf,
  PERIOD_OPTIONS,
  PLAN_FEATURES,
  type PlanFeature,
  toPlanDto,
} from "./subscription-plans.service.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Mã giao dịch gói: SB + 6 ký tự, dùng làm nội dung chuyển khoản */
export const SUBSCRIPTION_CODE = /SB[2-9A-HJ-NP-Z]{6}/g;
const MAX_PAYMENTS_PER_HOUR = 6;
const PAYMENT_HOURS = 24;
const MIN_AMOUNT = 2000;
const REMINDER_DAYS = [30, 7, 3, 1];
const AUTO_RENEW_DAYS = 7;
const DAY = 86_400_000;
const USER_MODEL = "App\\Models\\User";

export const checkoutBody = z.object({
  planId: z.number().int().positive(),
  periods: z
    .number()
    .int()
    .refine((n) => (PERIOD_OPTIONS as readonly number[]).includes(n), {
      message: "Số kỳ phải là 1, 3, 6, 9 hoặc 12.",
    }),
});
export const paymentQuery = zPage.extend({
  status: z.enum(["pending", "paid", "cancelled", "expired"]).optional(),
  partnerId: z.string().uuid().optional(),
});
export const confirmBody = z.object({
  amount: z.number().int().min(1).max(10_000_000_000),
  /** Mã giao dịch ngân hàng của khoản tiền đã nhận (bắt buộc như `SubscriptionPaymentResource` của 365sport), mỗi mã chỉ dùng một lần */
  reference: z.string().trim().min(1, "Nhập mã giao dịch ngân hàng.").max(120),
});

type SubRow = Prisma.partner_subscriptionsGetPayload<{
  include: { subscription_plans: true };
}>;
type PaymentRow = Prisma.subscription_paymentsGetPayload<{
  include: { subscription_plans: { select: { name: true } }; partners: { select: { name: true } } };
}>;

const PAYMENT_INCLUDE = {
  subscription_plans: { select: { name: true } },
  partners: { select: { name: true } },
} satisfies Prisma.subscription_paymentsInclude;

export type SubscriptionState = "trial" | "active" | "expired" | "cancelled";

/** Trạng thái hiệu lực: tính từ hạn dùng, không lưu cột (hết hạn là `expires_at` đã qua) */
export function stateOf(sub: {
  status: string;
  is_trial: boolean;
  expires_at: Date | null;
}): SubscriptionState {
  if (sub.status === "cancelled") return "cancelled";
  if (sub.expires_at && sub.expires_at.getTime() <= Date.now()) return "expired";
  return sub.is_trial ? "trial" : "active";
}

const daysLeft = (expiresAt: Date | null) =>
  expiresAt ? Math.floor((expiresAt.getTime() - Date.now()) / DAY) : null;

/** Cộng `months` tháng không tràn ngày (31/1 + 1 tháng = 28/2) */
export function addMonths(from: Date, months: number): Date {
  const result = new Date(from);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}

const toSubscriptionDto = (sub: SubRow) => ({
  plan: toPlanDto(sub.subscription_plans),
  state: stateOf(sub),
  isTrial: sub.is_trial,
  startedAt: sub.started_at?.toISOString() ?? null,
  expiresAt: sub.expires_at?.toISOString() ?? null,
  daysLeft: daysLeft(sub.expires_at),
  autoRenew: sub.auto_renew,
});

/**
 * Vòng đời gói dịch vụ của đối tác (như SubscriptionService của 365sport): tặng dùng thử khi duyệt đăng ký, đối tác trả phí
 * theo kỳ 1/3/6/9/12 tháng bằng chuyển khoản (mã VietQR, nội dung là mã giao dịch `SB...`, tiền về đúng số thì tự gia hạn),
 * nhắc trước khi hết hạn, khoá API (402) khi hết hạn cho tới khi thanh toán.
 */
@Injectable()
export class PartnerSubscriptionsService {
  private readonly logger = new Logger(PartnerSubscriptionsService.name);
  /** Trạng thái khoá theo đối tác, giữ ngắn để không truy vấn ở mọi request */
  private readonly gate = new Map<
    string,
    { at: number; locked: boolean; expiresAt: string | null }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly notifications: NotificationsService,
  ) {}

  /** Tên đối tác cho nội dung thông báo gửi quản trị */
  private async partnerName(partnerId: string) {
    const partner = await this.prisma.partners.findUnique({
      where: { id: partnerId },
      select: { name: true },
    });
    return partner?.name ?? "Đối tác";
  }

  flushGate() {
    this.gate.clear();
  }

  /**
   * Đối tác có đang bị khoá do hết hạn gói không. Miễn trừ: đối tác nền tảng và đối tác chưa có đăng ký gói (tạo tay trước
   * đây), như `SubscriptionGate` của 365sport.
   */
  async lockOf(partnerId: string): Promise<{ locked: boolean; expiresAt: string | null }> {
    const cached = this.gate.get(partnerId);
    if (cached && Date.now() - cached.at < 30_000) return cached;
    const partner = await this.prisma.partners.findFirst({
      where: { id: partnerId },
      select: { is_platform_partner: true, partner_subscriptions: true },
    });
    const sub = partner?.partner_subscriptions;
    const result =
      !partner || partner.is_platform_partner || !sub
        ? { locked: false, expiresAt: null }
        : {
            locked: ["expired", "cancelled"].includes(stateOf(sub)),
            expiresAt: sub.expires_at?.toISOString() ?? null,
          };
    this.gate.set(partnerId, { at: Date.now(), ...result });
    return result;
  }

  /**
   * Tính năng và số chi nhánh tối đa theo gói của đối tác. Không giới hạn khi: không có đối tác (sân của nền tảng), đối
   * tác nền tảng, hoặc chưa có đăng ký gói (như `Partner::hasFeature()` của 365sport).
   */
  async limitsOf(partnerId: string | null) {
    const open = { all: true as const, features: [] as PlanFeature[], maxBranches: null };
    if (!partnerId) return open;
    const partner = await this.prisma.partners.findFirst({
      where: { id: partnerId },
      select: {
        is_platform_partner: true,
        partner_subscriptions: { select: { subscription_plans: true } },
      },
    });
    const plan = partner?.partner_subscriptions?.subscription_plans;
    if (!partner || partner.is_platform_partner || !plan) return open;
    return { all: false as const, features: featuresOf(plan), maxBranches: plan.max_branches };
  }

  /** Chặn khi gói của đối tác không có tính năng này (403) */
  async assertFeature(partnerId: string | null, feature: PlanFeature) {
    const limits = await this.limitsOf(partnerId);
    if (limits.all || limits.features.includes(feature)) return;
    throw apiError(
      403,
      "plan_feature_disabled",
      `Gói dịch vụ của đối tác chưa có tính năng "${PLAN_FEATURES[feature]}". Nâng cấp gói để dùng.`,
    );
  }

  /** Chặn thêm sân khi đối tác đã đủ số chi nhánh tối đa của gói (409) */
  async assertBranchRoom(partnerId: string | null) {
    const limits = await this.limitsOf(partnerId);
    if (limits.all || limits.maxBranches === null) return;
    const used = await this.prisma.courts.count({ where: { partner_id: partnerId } });
    if (used >= limits.maxBranches) {
      throw apiError(
        409,
        "plan_branch_limit",
        `Gói dịch vụ chỉ cho tối đa ${limits.maxBranches} chi nhánh. Nâng cấp gói để thêm.`,
      );
    }
  }

  /* ---------- Gán gói và gia hạn ---------- */

  /** Admin hoặc luồng duyệt đăng ký gán gói; `expiresAt` null là không giới hạn */
  async assignPlan(
    db: Prisma.TransactionClient | PrismaService,
    partnerId: string,
    planId: bigint,
    expiresAt: Date | null,
    trial: boolean,
  ) {
    const now = new Date();
    const data = {
      plan_id: planId,
      status: trial ? "trial" : "active",
      is_trial: trial,
      started_at: now,
      expires_at: expiresAt,
      reminders_sent: [],
      renewal_link_sent_at: null,
      expired_notified_at: null,
      updated_at: now,
    };
    const sub = await db.partner_subscriptions.upsert({
      where: { partner_id: partnerId },
      create: { partner_id: partnerId, created_at: now, ...data },
      update: data,
    });
    this.flushGate();
    return sub;
  }

  /** Cộng `months` vào hạn (từ ngày hết hạn nếu còn hạn, ngược lại từ hôm nay) */
  private async extend(
    tx: Prisma.TransactionClient,
    partnerId: string,
    planId: bigint,
    months: number,
  ) {
    const existing = await tx.partner_subscriptions.findUnique({
      where: { partner_id: partnerId },
    });
    const base =
      existing?.expires_at && existing.expires_at.getTime() > Date.now()
        ? existing.expires_at
        : new Date();
    const expiresAt = addMonths(base, months);
    const now = new Date();
    await tx.partner_subscriptions.upsert({
      where: { partner_id: partnerId },
      create: {
        partner_id: partnerId,
        plan_id: planId,
        status: "active",
        is_trial: false,
        started_at: now,
        expires_at: expiresAt,
        reminders_sent: [],
        created_at: now,
        updated_at: now,
      },
      update: {
        plan_id: planId,
        status: "active",
        is_trial: false,
        expires_at: expiresAt,
        reminders_sent: [],
        renewal_link_sent_at: null,
        expired_notified_at: null,
        updated_at: now,
      },
    });
    this.flushGate();
    return expiresAt;
  }

  /* ---------- Đối tác tự xem và thanh toán ---------- */

  async mine(partnerId: string) {
    const [sub, payments] = await Promise.all([
      this.prisma.partner_subscriptions.findUnique({
        where: { partner_id: partnerId },
        include: { subscription_plans: true },
      }),
      this.prisma.subscription_payments.findMany({
        where: { partner_id: partnerId },
        include: PAYMENT_INCLUDE,
        orderBy: { id: "desc" },
        take: 12,
      }),
    ]);
    const account = this.platformAccount();
    return {
      subscription: sub ? toSubscriptionDto(sub) : null,
      payments: payments.map((row) => this.paymentDto(row, account)),
    };
  }

  /** Tài khoản nhận tiền gói của nền tảng (`PAYMENT_BANK_*`) */
  private platformAccount() {
    const bin = this.config.get("PAYMENT_BANK_BIN", { infer: true });
    const number = this.config.get("PAYMENT_BANK_ACCOUNT", { infer: true });
    const holder = this.config.get("PAYMENT_BANK_HOLDER", { infer: true });
    if (!bin || !number || !holder) return null;
    return {
      bankName: this.config.get("PAYMENT_BANK_NAME", { infer: true }) ?? null,
      bankBin: bin,
      accountNumber: number,
      accountHolder: holder,
    };
  }

  private paymentDto(row: PaymentRow, account = this.platformAccount()) {
    const open = row.status === "pending" && Number(row.amount_vnd) > 0;
    const amount = Number(row.amount_vnd);
    return {
      id: Number(row.id),
      code: row.transaction_code,
      partnerId: row.partner_id,
      partnerName: row.partners.name,
      planName: row.subscription_plans.name,
      amount,
      months: row.months,
      status: row.status as "pending" | "paid" | "cancelled" | "expired",
      source: row.source,
      isRenewal: row.is_renewal,
      note: row.note,
      paidAt: row.paid_at?.toISOString() ?? null,
      extendsTo: row.extends_to?.toISOString() ?? null,
      createdAt: row.created_at?.toISOString() ?? null,
      dueBy: row.payos_expired_at?.toISOString() ?? null,
      transfer:
        open && account
          ? {
              ...account,
              amount,
              content: row.transaction_code,
              qrUrl: vietQrUrl(account, amount, row.transaction_code),
            }
          : null,
    };
  }

  /**
   * Tạo yêu cầu thanh toán phí gói. Bấm nhiều lần dùng lại giao dịch đang chờ cùng gói và số kỳ; mỗi đối tác tạo tối đa 6
   * giao dịch mới mỗi giờ; gói chưa cấu hình phí thì ghi nhận yêu cầu (số tiền 0) để công ty báo số tiền và xác nhận.
   */
  async checkout(
    partnerId: string,
    planId: number,
    periods: number,
    renewal = false,
    source = "bank_transfer",
  ) {
    const plan = await this.prisma.subscription_plans.findUnique({ where: { id: BigInt(planId) } });
    if (!plan || !plan.is_active) {
      throw apiError(422, "plan_unavailable", "Gói này hiện không được bán.");
    }
    const months = plan.period_months * periods;
    const amount = amountFor(plan, periods);
    const free = Number(plan.price_vnd) < 1;
    const account = this.platformAccount();
    if (!free && !account) {
      throw apiError(
        422,
        "payment_not_configured",
        "Chưa cấu hình tài khoản nhận tiền của nền tảng. Vui lòng liên hệ công ty để thanh toán gói.",
      );
    }

    const existing = await this.prisma.subscription_payments.findFirst({
      where: {
        partner_id: partnerId,
        status: "pending",
        plan_id: plan.id,
        months,
        amount_vnd: free ? 0 : amount,
        OR: [{ payos_expired_at: null }, { payos_expired_at: { gt: new Date() } }],
      },
      include: PAYMENT_INCLUDE,
      orderBy: { id: "desc" },
    });
    if (existing) return this.paymentDto(existing, account);

    const recent = await this.prisma.subscription_payments.count({
      where: { partner_id: partnerId, created_at: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= MAX_PAYMENTS_PER_HOUR) {
      throw apiError(
        429,
        "too_many_payments",
        "Bạn thao tác quá nhiều lần, vui lòng thử lại sau ít phút.",
      );
    }
    if (!free && amount < MIN_AMOUNT) {
      throw apiError(422, "amount_too_low", "Số tiền thanh toán tối thiểu là 2.000đ.");
    }

    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.subscription_payments.updateMany({
        where: { partner_id: partnerId, status: "pending" },
        data: { status: "cancelled", updated_at: now },
      });
      return tx.subscription_payments.create({
        data: {
          partner_id: partnerId,
          plan_id: plan.id,
          transaction_code: await this.newCode(tx),
          amount_vnd: free ? 0 : amount,
          months,
          status: "pending",
          source: free ? "request" : source,
          is_renewal: renewal,
          payos_expired_at: free ? null : new Date(now.getTime() + PAYMENT_HOURS * 3_600_000),
          note: free
            ? "Yêu cầu đăng ký/gia hạn: gói chưa cấu hình phí, chờ công ty báo số tiền và xác nhận."
            : null,
          created_at: now,
          updated_at: now,
        },
        include: PAYMENT_INCLUDE,
      });
    });
    // Gói chưa có phí: yêu cầu của đối tác cần công ty báo giá và xác nhận
    if (free) {
      await this.notifications.toSuperAdmins(
        "Đối tác yêu cầu gói dịch vụ",
        `${await this.partnerName(partnerId)} yêu cầu gói ${plan.name} (${months} tháng), cần báo số tiền và xác nhận.`,
        "info",
        "/admin/subscription-plans/",
      );
    }
    return this.paymentDto(row, account);
  }

  /** Đối tác huỷ yêu cầu thanh toán đang chờ của chính mình */
  async cancel(partnerId: string, id: number) {
    const done = await this.prisma.subscription_payments.updateMany({
      where: { id: BigInt(id), partner_id: partnerId, status: "pending" },
      data: { status: "cancelled", updated_at: new Date() },
    });
    if (done.count === 0) {
      throw apiError(409, "not_cancellable", "Chỉ huỷ được giao dịch đang chờ thanh toán.");
    }
    return { ok: true };
  }

  /* ---------- Ghi nhận tiền về ---------- */

  /**
   * Ghi nhận thanh toán (webhook ngân hàng hoặc admin xác nhận): tự đổi sang gói đã trả và gia hạn. Mỗi mã tham chiếu chỉ
   * ghi một lần; số tiền thiếu thì không kích hoạt, ghi chú để xử lý thủ công. Trả null nếu bỏ qua.
   */
  async markPaid(paymentId: bigint, paidVnd: number, reference: string) {
    const flags: { short: { partnerId: string; expected: number; code: string } | null } = {
      short: null,
    };
    const done = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${`subpay:${paymentId}`}))`;
      const payment = await tx.subscription_payments.findUniqueOrThrow({
        where: { id: paymentId },
      });
      const duplicate = await tx.subscription_payments.count({
        where: { bank_reference: reference, id: { not: paymentId } },
      });
      if (payment.status === "paid" || duplicate > 0) return null;
      if (payment.status !== "pending" && payment.status !== "expired") return null;
      if (paidVnd < Number(payment.amount_vnd)) {
        await tx.subscription_payments.update({
          where: { id: paymentId },
          data: {
            note: `${payment.note ? `${payment.note} | ` : ""}Nhận ${paidVnd}đ, thiếu so với ${Number(payment.amount_vnd)}đ (mã ${reference}): cần xử lý thủ công.`.slice(
              0,
              1000,
            ),
            updated_at: new Date(),
          },
        });
        flags.short = {
          partnerId: payment.partner_id,
          expected: Number(payment.amount_vnd),
          code: payment.transaction_code,
        };
        return null;
      }
      const expiresAt = await this.extend(tx, payment.partner_id, payment.plan_id, payment.months);
      const paid = await tx.subscription_payments.update({
        where: { id: paymentId },
        data: {
          // Yêu cầu của gói chưa có phí: ghi số tiền thực nhận
          amount_vnd: Number(payment.amount_vnd) > 0 ? payment.amount_vnd : paidVnd,
          status: "paid",
          bank_reference: reference,
          paid_at: new Date(),
          extends_to: expiresAt,
          updated_at: new Date(),
        },
        include: PAYMENT_INCLUDE,
      });
      return paid;
    });
    const short = flags.short;
    if (short) {
      await this.notifications.toSuperAdmins(
        "Đối tác chuyển thiếu tiền gói dịch vụ",
        `${await this.partnerName(short.partnerId)} chuyển ${paidVnd.toLocaleString("vi-VN")}đ, thiếu so với ${short.expected.toLocaleString("vi-VN")}đ (mã ${short.code}). Cần xử lý thủ công.`,
        "warning",
        "/admin/subscription-plans/",
      );
    }
    if (done) {
      await this.notifications.toSuperAdmins(
        "Đối tác đã thanh toán gói dịch vụ",
        `${await this.partnerName(done.partner_id)} thanh toán gói ${done.subscription_plans.name} (mã ${done.transaction_code}).`,
        "success",
        "/admin/subscription-plans/",
      );
      await this.notifyPartner(
        done.partner_id,
        "Thanh toán gói dịch vụ thành công",
        `Gói ${done.subscription_plans.name} đã được gia hạn đến ${done.extends_to?.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) ?? ""} (mã ${done.transaction_code}).`,
        "success",
      );
    }
    return done;
  }

  /** Tiền chuyển khoản về có mã `SB...` trong nội dung: khớp giao dịch đang chờ thì ghi nhận. Trả null nếu không phải tiền gói. */
  async receive(tx: {
    provider?: TransferProvider;
    id: string;
    amount: number;
    content: string;
    accountNumber: string | null;
  }) {
    const clean = tx.content.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const codes = [...new Set(clean.match(SUBSCRIPTION_CODE) ?? [])];
    if (codes.length === 0) return null;
    const payment = await this.prisma.subscription_payments.findFirst({
      where: { transaction_code: { in: codes } },
    });
    if (!payment) return null;
    const account = this.platformAccount();
    if (account && tx.accountNumber && tx.accountNumber !== account.accountNumber) {
      return "account_mismatch" as const;
    }
    const done = await this.markPaid(payment.id, tx.amount, transferRef(tx));
    return done ? ("subscription_confirmed" as const) : ("amount_mismatch" as const);
  }

  /* ---------- Admin ---------- */

  async listPayments(query: z.infer<typeof paymentQuery>) {
    const where: Prisma.subscription_paymentsWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.partnerId && { partner_id: query.partnerId }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.subscription_payments.findMany({
        where,
        include: PAYMENT_INCLUDE,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.subscription_payments.count({ where }),
    ]);
    const account = this.platformAccount();
    return {
      items: rows.map((row) => this.paymentDto(row, account)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Admin xác nhận đã nhận tiền (yêu cầu gói chưa có phí, hoặc tiền về nhưng webhook không khớp) */
  async adminConfirm(id: number, amount: number, reference: string) {
    const found = await this.prisma.subscription_payments.findUnique({ where: { id: BigInt(id) } });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy giao dịch.");
    if (found.status === "paid") throw apiError(409, "already_paid", "Giao dịch đã ghi nhận.");
    // Như 365sport: chỉ xác nhận tay giao dịch đang chờ (tiền về muộn cho giao dịch hết hạn do webhook tự khớp)
    if (found.status !== "pending") {
      throw apiError(409, "not_pending", "Chỉ xác nhận được giao dịch đang chờ thanh toán.");
    }
    const used = await this.prisma.subscription_payments.count({
      where: { bank_reference: reference, id: { not: found.id } },
    });
    if (used > 0) {
      throw apiError(
        409,
        "reference_used",
        "Mã giao dịch ngân hàng này đã được dùng cho một giao dịch khác.",
      );
    }
    const done = await this.markPaid(found.id, amount, reference);
    if (!done) {
      throw apiError(
        422,
        "amount_too_low",
        `Số tiền nhận thấp hơn ${Number(found.amount_vnd)}đ của giao dịch.`,
      );
    }
    return this.paymentDto(done);
  }

  /** Admin gán hoặc đổi gói cho đối tác (hạn null là không giới hạn) */
  async adminAssign(partnerId: string, planId: number, expiresAt: Date | null, trial: boolean) {
    const [partner, plan] = await Promise.all([
      this.prisma.partners.findFirst({
        where: { id: partnerId, deleted_at: null },
        select: { id: true },
      }),
      this.prisma.subscription_plans.findUnique({ where: { id: BigInt(planId) } }),
    ]);
    if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    if (!plan) throw apiError(404, "plan_not_found", "Không tìm thấy gói dịch vụ.");
    await this.assignPlan(this.prisma, partnerId, plan.id, expiresAt, trial);
    return { ok: true };
  }

  /* ---------- Tác vụ định kỳ ---------- */

  /**
   * Nhắc hạn, báo hết hạn, tạo giao dịch gia hạn tự động và dọn giao dịch cũ (như `subscriptions:process` của 365sport).
   * Chạy lặp không gửi trùng nhờ cờ đã nhắc trên đăng ký gói.
   */
  async processDaily() {
    const stats = { expiredNotified: 0, reminders: 0, renewals: 0, paymentsExpired: 0, pruned: 0 };
    const now = new Date();
    stats.paymentsExpired = (
      await this.prisma.subscription_payments.updateMany({
        where: { status: "pending", payos_expired_at: { lt: now } },
        data: { status: "expired", updated_at: now },
      })
    ).count;
    // Yêu cầu của gói chưa có phí quá 7 ngày chưa xử lý thì đóng; giao dịch huỷ hoặc hết hạn quá 30 ngày thì xoá (chưa có tiền)
    await this.prisma.subscription_payments.updateMany({
      where: {
        status: "pending",
        source: "request",
        created_at: { lt: new Date(now.getTime() - 7 * DAY) },
      },
      data: { status: "expired", updated_at: now },
    });
    stats.pruned = (
      await this.prisma.subscription_payments.deleteMany({
        where: {
          status: { in: ["cancelled", "expired"] },
          updated_at: { lt: new Date(now.getTime() - 30 * DAY) },
        },
      })
    ).count;

    const subs = await this.prisma.partner_subscriptions.findMany({
      where: {
        status: { not: "cancelled" },
        expires_at: { not: null },
        partners: { is_platform_partner: false, deleted_at: null },
      },
      include: { subscription_plans: true },
    });
    for (const sub of subs) {
      if (!sub.expires_at) continue;
      if (stateOf(sub) === "expired") {
        if (!sub.expired_notified_at) {
          await this.prisma.partner_subscriptions.update({
            where: { id: sub.id },
            data: { expired_notified_at: now },
          });
          await this.notifyPartner(
            sub.partner_id,
            "Gói dịch vụ đã hết hạn",
            "Tài khoản bị khoá các tính năng. Vui lòng thanh toán phí để tiếp tục sử dụng.",
            "danger",
          );
          await this.notifications.toSuperAdmins(
            "Gói dịch vụ của đối tác đã hết hạn",
            `${await this.partnerName(sub.partner_id)} hết hạn gói ${sub.subscription_plans.name}, các tính năng đang bị khoá.`,
            "warning",
            "/admin/subscription-plans/",
          );
          stats.expiredNotified++;
        }
        continue;
      }
      const days = Math.ceil((sub.expires_at.getTime() - now.getTime()) / DAY);
      const sent = Array.isArray(sub.reminders_sent) ? (sub.reminders_sent as number[]) : [];
      const marks = [...REMINDER_DAYS].sort((a, b) => a - b);
      const due = marks.find((mark) => days <= mark && !sent.includes(mark));
      if (due !== undefined) {
        await this.prisma.partner_subscriptions.update({
          where: { id: sub.id },
          data: {
            reminders_sent: [...new Set([...sent, ...marks.filter((mark) => mark >= days)])],
          },
        });
        await this.notifyPartner(
          sub.partner_id,
          "Gói dịch vụ sắp hết hạn",
          `Gói ${sub.subscription_plans.name} còn ${Math.max(days, 0)} ngày (hết hạn ${sub.expires_at.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}). Vui lòng gia hạn để không bị gián đoạn.`,
          "warning",
        );
        stats.reminders++;
      }
      if (
        sub.auto_renew &&
        !sub.renewal_link_sent_at &&
        days <= AUTO_RENEW_DAYS &&
        Number(sub.subscription_plans.price_vnd) > 0
      ) {
        try {
          const payment = await this.checkout(
            sub.partner_id,
            Number(sub.plan_id),
            1,
            true,
            "auto_renew",
          );
          await this.prisma.partner_subscriptions.update({
            where: { id: sub.id },
            data: { renewal_link_sent_at: now },
          });
          await this.notifyPartner(
            sub.partner_id,
            "Thanh toán gia hạn gói dịch vụ",
            `Đã tạo sẵn giao dịch gia hạn ${payment.amount}đ (mã ${payment.code}). Mở mục Gói dịch vụ để thanh toán.`,
            "info",
          );
          stats.renewals++;
        } catch (error) {
          this.logger.warn(`Không tạo được giao dịch gia hạn tự động: ${(error as Error).message}`);
        }
      }
    }
    return stats;
  }

  /** Thông báo tới mọi tài khoản của đối tác (bảng `notifications` kiểu Laravel) */
  async notifyPartner(
    partnerId: string,
    title: string,
    body: string,
    level: "info" | "success" | "warning" | "danger",
  ) {
    const users = await this.prisma.users.findMany({
      where: { partner_id: partnerId, deleted_at: null },
      select: { id: true },
    });
    if (users.length === 0) return;
    const now = new Date();
    await this.prisma.notifications.createMany({
      data: users.map((user) => ({
        id: randomUUID(),
        type: "subscription",
        notifiable_type: USER_MODEL,
        notifiable_id: user.id,
        data: { title, body, level },
        created_at: now,
        updated_at: now,
      })),
    });
  }

  private async newCode(tx: Prisma.TransactionClient) {
    for (;;) {
      const code = `SB${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")}`;
      if ((await tx.subscription_payments.count({ where: { transaction_code: code } })) === 0)
        return code;
    }
  }
}
