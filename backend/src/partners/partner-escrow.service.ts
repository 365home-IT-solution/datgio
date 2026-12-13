import { randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

type Tx = Prisma.TransactionClient;

const money = z.number().int().min(1, "Số tiền phải lớn hơn 0.").max(10_000_000_000);
const note = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);
const when = z
  .string()
  .datetime({ offset: true, message: "Thời điểm không hợp lệ." })
  .nullish()
  .transform((value) => (value ? new Date(value) : null));

export const DEDUCTION_TYPES = ["damage", "penalty", "refund_advance", "other"] as const;

export const escrowQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  state: z.enum(["all", "below", "suspended", "terminated"]).default("all"),
});
export const settingsBody = z.object({
  minAmount: z.number().int().min(0).max(10_000_000_000).nullable(),
  enforcedFrom: when,
  topupDueAt: when,
});
export const depositBody = z.object({ amount: money, bankReference: note(255) });
export const adjustBody = z.object({
  amount: z
    .number()
    .int()
    .min(-10_000_000_000)
    .max(10_000_000_000)
    .refine((value) => value !== 0, "Số tiền khác 0."),
  reason: z.string().trim().min(1, "Nhập lý do điều chỉnh.").max(500),
});
export const deductionBody = z.object({
  type: z.enum(DEDUCTION_TYPES),
  amount: money,
  reason: z.string().trim().min(1, "Nhập lý do trừ.").max(2000),
  orderCode: note(255),
  reference: note(255),
  isUrgent: z.boolean().default(false),
  respondHours: z.number().int().min(0).max(720).default(72),
});
export const disputeBody = z.object({
  reason: z.string().trim().min(1, "Nhập lý do khiếu nại.").max(2000),
});
export const applyBody = z.object({ force: z.boolean().default(false) });
export const resolveBody = z
  .object({
    resolution: z.enum(["upheld", "reduced", "waived"]),
    finalAmount: z.number().int().min(1).max(10_000_000_000).nullish(),
    note: note(2000),
  })
  .refine((body) => body.resolution !== "reduced" || body.finalAmount, {
    path: ["finalAmount"],
    message: "Nhập số tiền sau khi giảm.",
  });
export const reverseBody = z.object({
  reason: z.string().trim().min(1, "Nhập lý do hoàn lại.").max(500),
});

export const claimQuery = zPage.extend({
  status: z.enum(["all", "open", "overdue", "resolved", "cancelled"]).default("all"),
  q: z.string().trim().max(100).optional(),
  partnerId: z.string().uuid().optional(),
});
export const claimBody = z.object({
  orderCode: z.string().trim().min(1, "Nhập mã đơn.").max(255),
  amount: money,
  reason: z.string().trim().min(1, "Nhập lý do.").max(2000),
  dueDays: z.number().int().min(1).max(60).default(3),
});
export const claimResolveBody = z.object({
  method: z.enum(["transfer", "cash", "escrow"]),
  amount: money,
  note: note(500),
});

const code = (prefix: string) =>
  `${prefix}${randomBytes(4).toString("hex").toUpperCase()}`.slice(0, 20);
const iso = (date: Date | null) => date?.toISOString() ?? null;
const DAY = 86_400_000;

type Deduction = Prisma.partner_escrow_deductionsGetPayload<object>;

const deductionDto = (row: Deduction) => ({
  id: Number(row.id),
  type: row.type,
  caseCode: row.case_code,
  amount: Number(row.amount),
  finalAmount: row.final_amount === null ? null : Number(row.final_amount),
  status: row.status,
  isUrgent: row.is_urgent,
  reason: row.reason,
  orderCode: row.order_code,
  reference: row.reference,
  respondBy: iso(row.respond_by),
  disputeReason: row.dispute_reason,
  disputedAt: iso(row.disputed_at),
  resolution: row.resolution,
  resolutionNote: row.resolution_note,
  resolvedAt: iso(row.resolved_at),
  appliedAt: iso(row.applied_at),
  createdAt: iso(row.created_at),
});

/**
 * Ký quỹ của đối tác: số dư nằm ở `partners.escrow_balance`, mọi biến động ghi thành một dòng sổ (`partner_escrow_entries`)
 * cùng transaction với việc đổi số dư nên số dư luôn bằng tổng sổ. Khoản trừ có hạn phản hồi để đối tác khiếu nại; khoản đã
 * trừ chỉ gỡ được bằng dòng hoàn lại (không sửa, không xoá dòng cũ). Dưới mức tối thiểu khi đã đến ngày áp dụng thì đối tác
 * bị đánh dấu tạm ngưng, nạp đủ thì tự gỡ.
 */
@Injectable()
export class PartnerEscrowService {
  constructor(private readonly prisma: PrismaService) {}

  private async partner(id: string, tx: Tx | PrismaService = this.prisma) {
    const row = await tx.partners.findFirst({
      where: { id, deleted_at: null, verification_status: "approved" },
    });
    if (!row) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    return row;
  }

  /** Khoá dòng đối tác trong transaction để các biến động số dư nối tiếp nhau, không chồng lên nhau */
  private async lock(tx: Tx, id: string) {
    await tx.$executeRaw`select 1 from partners where id = ${id}::uuid for update`;
    return this.partner(id, tx);
  }

  private async book(
    tx: Tx,
    partnerId: string,
    data: {
      type: string;
      amount: number;
      reason?: string | null;
      orderCode?: string | null;
      reference?: string | null;
      deductionId?: bigint | null;
      depositId?: bigint | null;
      reversesEntryId?: bigint | null;
      isUrgent?: boolean;
      actorId: string | null;
    },
  ) {
    const partner = await this.lock(tx, partnerId);
    const balance = Number(partner.escrow_balance) + data.amount;
    if (balance < 0) {
      throw apiError(422, "escrow_insufficient", "Số dư ký quỹ không đủ.");
    }
    const now = new Date();
    const entry = await tx.partner_escrow_entries.create({
      data: {
        partner_id: partnerId,
        type: data.type,
        amount: data.amount,
        balance_after: balance,
        reason: data.reason ?? null,
        order_code: data.orderCode ?? null,
        reference: data.reference ?? null,
        deduction_id: data.deductionId ?? null,
        deposit_id: data.depositId ?? null,
        reverses_entry_id: data.reversesEntryId ?? null,
        is_urgent: data.isUrgent ?? false,
        created_by: data.actorId,
        created_at: now,
      },
    });
    const min = partner.escrow_min_amount === null ? 0 : Number(partner.escrow_min_amount);
    const enforced = partner.escrow_enforced_from !== null && partner.escrow_enforced_from <= now;
    const below = enforced && min > 0 && balance < min;
    await tx.partners.update({
      where: { id: partnerId },
      data: {
        escrow_balance: balance,
        escrow_suspended_at: below ? (partner.escrow_suspended_at ?? now) : null,
        updated_at: now,
      },
    });
    return entry;
  }

  /* ---------- Đối tác ---------- */

  async overview(query: z.infer<typeof escrowQuery>) {
    const where: Prisma.partnersWhereInput = {
      deleted_at: null,
      verification_status: "approved",
      ...(query.q && { name: { contains: query.q, mode: "insensitive" } }),
      ...(query.state === "suspended" && { escrow_suspended_at: { not: null } }),
      ...(query.state === "terminated" && { escrow_terminated_at: { not: null } }),
    };
    const rows = await this.prisma.partners.findMany({
      where,
      select: {
        id: true,
        name: true,
        escrow_balance: true,
        escrow_min_amount: true,
        escrow_enforced_from: true,
        escrow_topup_due_at: true,
        escrow_suspended_at: true,
        escrow_terminated_at: true,
      },
      orderBy: { name: "asc" },
    });
    const items = rows
      .map((row) => {
        const min = row.escrow_min_amount === null ? null : Number(row.escrow_min_amount);
        const balance = Number(row.escrow_balance);
        return {
          id: row.id,
          name: row.name,
          balance,
          minAmount: min,
          shortfall: min !== null && balance < min ? min - balance : 0,
          enforcedFrom: iso(row.escrow_enforced_from),
          topupDueAt: iso(row.escrow_topup_due_at),
          suspendedAt: iso(row.escrow_suspended_at),
          terminatedAt: iso(row.escrow_terminated_at),
        };
      })
      .filter((item) => query.state !== "below" || item.shortfall > 0);
    const start = (query.page - 1) * query.limit;
    const totals = await this.prisma.partners.aggregate({
      where: { deleted_at: null, verification_status: "approved" },
      _sum: { escrow_balance: true },
    });
    return {
      items: items.slice(start, start + query.limit),
      total: items.length,
      page: query.page,
      limit: query.limit,
      totalBalance: Number(totals._sum.escrow_balance ?? 0),
    };
  }

  async get(partnerId: string) {
    const partner = await this.partner(partnerId);
    const [deposits, deductions, entries] = await Promise.all([
      this.prisma.partner_escrow_deposits.findMany({
        where: { partner_id: partnerId },
        orderBy: { id: "desc" },
        take: 50,
      }),
      this.prisma.partner_escrow_deductions.findMany({
        where: { partner_id: partnerId },
        orderBy: { id: "desc" },
        take: 100,
      }),
      this.prisma.partner_escrow_entries.findMany({
        where: { partner_id: partnerId },
        orderBy: { id: "desc" },
        take: 100,
      }),
    ]);
    const min = partner.escrow_min_amount === null ? null : Number(partner.escrow_min_amount);
    const balance = Number(partner.escrow_balance);
    return {
      settings: {
        balance,
        minAmount: min,
        shortfall: min !== null && balance < min ? min - balance : 0,
        enforcedFrom: iso(partner.escrow_enforced_from),
        topupDueAt: iso(partner.escrow_topup_due_at),
        suspendedAt: iso(partner.escrow_suspended_at),
        terminatedAt: iso(partner.escrow_terminated_at),
      },
      deposits: deposits.map((row) => ({
        id: Number(row.id),
        transactionCode: row.transaction_code,
        amount: Number(row.amount),
        status: row.status,
        bankReference: row.bank_reference,
        paidAt: iso(row.paid_at),
        createdAt: iso(row.created_at),
      })),
      deductions: deductions.map(deductionDto),
      entries: entries.map((row) => ({
        id: Number(row.id),
        type: row.type,
        amount: Number(row.amount),
        balanceAfter: Number(row.balance_after),
        reason: row.reason,
        orderCode: row.order_code,
        reference: row.reference,
        isUrgent: row.is_urgent,
        reversesEntryId: row.reverses_entry_id === null ? null : Number(row.reverses_entry_id),
        createdAt: iso(row.created_at),
      })),
    };
  }

  async saveSettings(partnerId: string, body: z.infer<typeof settingsBody>) {
    await this.prisma.$transaction(async (tx) => {
      const partner = await this.lock(tx, partnerId);
      const min = body.minAmount;
      const enforced = body.enforcedFrom;
      const now = new Date();
      const below =
        enforced !== null &&
        enforced <= now &&
        min !== null &&
        min > 0 &&
        Number(partner.escrow_balance) < min;
      await tx.partners.update({
        where: { id: partnerId },
        data: {
          escrow_min_amount: min,
          escrow_enforced_from: enforced,
          escrow_topup_due_at: body.topupDueAt,
          escrow_suspended_at: below ? (partner.escrow_suspended_at ?? now) : null,
          updated_at: now,
        },
      });
    });
    return this.get(partnerId);
  }

  /** Chấm dứt ký quỹ (đối tác thôi hợp tác) hoặc mở lại; chỉ được chấm dứt khi số dư đã về 0 (đã hoàn cho đối tác) */
  async setTerminated(partnerId: string, terminated: boolean) {
    const partner = await this.partner(partnerId);
    if (terminated && Number(partner.escrow_balance) > 0) {
      throw apiError(
        409,
        "escrow_not_empty",
        "Còn số dư ký quỹ. Hoàn tiền cho đối tác (điều chỉnh giảm) trước khi chấm dứt.",
      );
    }
    await this.prisma.partners.update({
      where: { id: partnerId },
      data: { escrow_terminated_at: terminated ? new Date() : null, updated_at: new Date() },
    });
    return this.get(partnerId);
  }

  /* ---------- Nạp tiền và điều chỉnh ---------- */

  async deposit(user: AuthUser, partnerId: string, body: z.infer<typeof depositBody>) {
    await this.partner(partnerId);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const deposit = await tx.partner_escrow_deposits.create({
        data: {
          partner_id: partnerId,
          transaction_code: code("KQ"),
          amount: body.amount,
          status: "paid",
          bank_reference: body.bankReference,
          paid_at: now,
          created_by: user.id,
          created_at: now,
          updated_at: now,
        },
      });
      await this.book(tx, partnerId, {
        type: "deposit",
        amount: body.amount,
        reference: deposit.transaction_code,
        depositId: deposit.id,
        actorId: user.id,
      });
    });
    return this.get(partnerId);
  }

  async adjust(user: AuthUser, partnerId: string, body: z.infer<typeof adjustBody>) {
    await this.partner(partnerId);
    await this.prisma.$transaction((tx) =>
      this.book(tx, partnerId, {
        type: "adjustment",
        amount: body.amount,
        reason: body.reason,
        actorId: user.id,
      }),
    );
    return this.get(partnerId);
  }

  /* ---------- Khoản trừ ---------- */

  async createDeduction(user: AuthUser, partnerId: string, body: z.infer<typeof deductionBody>) {
    await this.partner(partnerId);
    const now = new Date();
    await this.prisma.partner_escrow_deductions.create({
      data: {
        partner_id: partnerId,
        type: body.type,
        case_code: code("KT"),
        amount: body.amount,
        status: "pending",
        is_urgent: body.isUrgent,
        reason: body.reason,
        order_code: body.orderCode,
        reference: body.reference,
        respond_by: new Date(now.getTime() + body.respondHours * 3_600_000),
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return this.get(partnerId);
  }

  private async deduction(tx: Tx, partnerId: string, id: number) {
    const row = await tx.partner_escrow_deductions.findFirst({
      where: { id: BigInt(id), partner_id: partnerId },
    });
    if (!row) throw apiError(404, "deduction_not_found", "Không tìm thấy khoản trừ.");
    return row;
  }

  /** Ghi nhận đối tác khiếu nại (admin nhập thay khi đối tác phản hồi ngoài hệ thống); chỉ trước khi khoản trừ được áp dụng */
  async dispute(user: AuthUser, partnerId: string, id: number, body: z.infer<typeof disputeBody>) {
    const now = new Date();
    const done = await this.prisma.partner_escrow_deductions.updateMany({
      where: { id: BigInt(id), partner_id: partnerId, status: "pending" },
      data: {
        status: "disputed",
        dispute_reason: body.reason,
        disputed_at: now,
        disputed_by: user.id,
        updated_at: now,
      },
    });
    if (done.count === 0) {
      throw apiError(
        409,
        "deduction_not_pending",
        "Chỉ khiếu nại được khoản trừ đang chờ phản hồi.",
      );
    }
    return this.get(partnerId);
  }

  private async debit(
    tx: Tx,
    user: AuthUser,
    row: Deduction,
    amount: number,
    patch: Prisma.partner_escrow_deductionsUpdateInput,
  ) {
    const now = new Date();
    await this.book(tx, row.partner_id, {
      type: "deduction",
      amount: -amount,
      reason: row.reason,
      orderCode: row.order_code,
      reference: row.case_code,
      deductionId: row.id,
      isUrgent: row.is_urgent,
      actorId: user.id,
    });
    await tx.partner_escrow_deductions.update({
      where: { id: row.id },
      data: {
        ...patch,
        final_amount: amount,
        status: "applied",
        applied_at: now,
        updated_at: now,
      },
    });
  }

  /** Áp dụng khoản trừ chưa bị khiếu nại: chỉ khi đã hết hạn phản hồi, hoặc admin ép (ghi nhận đối tác đồng ý) */
  async apply(user: AuthUser, partnerId: string, id: number, body: z.infer<typeof applyBody>) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.deduction(tx, partnerId, id);
      if (row.status !== "pending") {
        throw apiError(409, "deduction_not_pending", "Khoản trừ này không còn ở trạng thái chờ.");
      }
      if (!body.force && row.respond_by && row.respond_by > new Date()) {
        throw apiError(
          409,
          "respond_window_open",
          "Chưa hết hạn phản hồi của đối tác. Chọn áp dụng ngay nếu đối tác đã đồng ý.",
        );
      }
      await this.debit(tx, user, row, Number(row.amount), {});
    });
    return this.get(partnerId);
  }

  /** Giải quyết khiếu nại: giữ nguyên (trừ đủ), giảm (trừ số mới) hoặc miễn (không trừ) */
  async resolve(user: AuthUser, partnerId: string, id: number, body: z.infer<typeof resolveBody>) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.deduction(tx, partnerId, id);
      if (row.status !== "disputed") {
        throw apiError(
          409,
          "deduction_not_disputed",
          "Khoản trừ này không có khiếu nại cần xử lý.",
        );
      }
      const now = new Date();
      const patch = {
        resolution: body.resolution,
        resolution_note: body.note,
        resolved_at: now,
        resolved_by: user.id,
      };
      if (body.resolution === "waived") {
        await tx.partner_escrow_deductions.update({
          where: { id: row.id },
          data: { ...patch, status: "waived", updated_at: now },
        });
        return;
      }
      const amount = body.resolution === "reduced" ? (body.finalAmount ?? 0) : Number(row.amount);
      if (amount >= Number(row.amount) && body.resolution === "reduced") {
        throw apiError(422, "invalid_amount", "Số tiền sau khi giảm phải nhỏ hơn số tiền ban đầu.");
      }
      await this.debit(tx, user, row, amount, patch);
    });
    return this.get(partnerId);
  }

  async cancel(partnerId: string, id: number) {
    const now = new Date();
    const done = await this.prisma.partner_escrow_deductions.updateMany({
      where: { id: BigInt(id), partner_id: partnerId, status: { in: ["pending", "disputed"] } },
      data: { status: "cancelled", updated_at: now },
    });
    if (done.count === 0) {
      throw apiError(409, "deduction_not_open", "Chỉ huỷ được khoản trừ chưa áp dụng.");
    }
    return this.get(partnerId);
  }

  /** Hoàn lại khoản đã trừ bằng dòng sổ mới (cộng lại), dòng cũ giữ nguyên */
  async reverse(user: AuthUser, partnerId: string, id: number, body: z.infer<typeof reverseBody>) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.deduction(tx, partnerId, id);
      if (row.status !== "applied") {
        throw apiError(409, "deduction_not_applied", "Chỉ hoàn lại được khoản đã trừ.");
      }
      const original = await tx.partner_escrow_entries.findFirst({
        where: { deduction_id: row.id, type: "deduction" },
        orderBy: { id: "desc" },
      });
      if (!original) throw apiError(409, "entry_missing", "Không tìm thấy dòng sổ của khoản trừ.");
      await this.book(tx, partnerId, {
        type: "reversal",
        amount: -Number(original.amount),
        reason: body.reason,
        orderCode: row.order_code,
        reference: row.case_code,
        deductionId: row.id,
        reversesEntryId: original.id,
        actorId: user.id,
      });
      await tx.partner_escrow_deductions.update({
        where: { id: row.id },
        data: { status: "reversed", updated_at: new Date() },
      });
    });
    return this.get(partnerId);
  }

  /* ---------- Yêu cầu hoàn tiền cho khách của đối tác ---------- */

  private claimDto = (
    row: Prisma.partner_refund_claimsGetPayload<{
      include: { partners: { select: { name: true } } };
    }>,
  ) => ({
    id: Number(row.id),
    partnerId: row.partner_id,
    partnerName: row.partners.name,
    orderCode: row.order_code,
    amount: Number(row.amount),
    reason: row.reason,
    status: row.status,
    overdue: row.status === "open" && row.due_at < new Date(),
    requestedAt: iso(row.requested_at),
    dueAt: iso(row.due_at),
    resolvedAt: iso(row.resolved_at),
    refundMethod: row.refund_method,
    refundedAmount: row.refunded_amount === null ? null : Number(row.refunded_amount),
    refundNote: row.refund_note,
  });

  async claims(query: z.infer<typeof claimQuery>) {
    const now = new Date();
    const where: Prisma.partner_refund_claimsWhereInput = {
      ...(query.partnerId && { partner_id: query.partnerId }),
      ...(query.q && { order_code: { contains: query.q, mode: "insensitive" } }),
      ...(query.status === "open" && { status: "open" }),
      ...(query.status === "overdue" && { status: "open", due_at: { lt: now } }),
      ...(query.status === "resolved" && { status: "resolved" }),
      ...(query.status === "cancelled" && { status: "cancelled" }),
    };
    const [rows, total, open, overdue] = await Promise.all([
      this.prisma.partner_refund_claims.findMany({
        where,
        include: { partners: { select: { name: true } } },
        orderBy: [{ status: "asc" }, { due_at: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.partner_refund_claims.count({ where }),
      this.prisma.partner_refund_claims.count({ where: { status: "open" } }),
      this.prisma.partner_refund_claims.count({ where: { status: "open", due_at: { lt: now } } }),
    ]);
    return {
      items: rows.map(this.claimDto),
      total,
      page: query.page,
      limit: query.limit,
      open,
      overdue,
    };
  }

  async createClaim(user: AuthUser, body: z.infer<typeof claimBody>) {
    const order = await this.prisma.orders.findUnique({
      where: { order_code: body.orderCode },
      select: { id: true, order_code: true, partner_id: true, full_amount: true, amount: true },
    });
    if (!order) throw apiError(404, "order_not_found", "Không tìm thấy đơn theo mã đã nhập.");
    if (!order.partner_id) {
      throw apiError(422, "order_without_partner", "Đơn này không thuộc đối tác nào.");
    }
    const total = Number(order.full_amount ?? order.amount ?? 0);
    if (total > 0 && body.amount > total) {
      throw apiError(422, "amount_too_large", "Số tiền yêu cầu hoàn vượt giá trị đơn.");
    }
    const open = await this.prisma.partner_refund_claims.count({
      where: { order_id: order.id, status: "open" },
    });
    if (open > 0) {
      throw apiError(409, "claim_exists", "Đơn này đã có yêu cầu hoàn đang mở.");
    }
    const now = new Date();
    const row = await this.prisma.partner_refund_claims.create({
      data: {
        partner_id: order.partner_id,
        order_id: order.id,
        order_code: order.order_code ?? body.orderCode,
        amount: body.amount,
        reason: body.reason,
        status: "open",
        requested_at: now,
        due_at: new Date(now.getTime() + body.dueDays * DAY),
        requested_by: user.id,
        created_at: now,
        updated_at: now,
      },
      include: { partners: { select: { name: true } } },
    });
    return this.claimDto(row);
  }

  /** Đối tác hoàn tiền cho khách xong: ghi nhận cách hoàn và số đã hoàn; hoàn bằng ký quỹ thì trừ thẳng số dư */
  async resolveClaim(user: AuthUser, id: number, body: z.infer<typeof claimResolveBody>) {
    const row = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.partner_refund_claims.findUnique({ where: { id: BigInt(id) } });
      if (!claim) throw apiError(404, "claim_not_found", "Không tìm thấy yêu cầu hoàn.");
      if (claim.status !== "open") {
        throw apiError(409, "claim_not_open", "Yêu cầu này đã được xử lý.");
      }
      if (body.amount > Number(claim.amount)) {
        throw apiError(422, "amount_too_large", "Số tiền đã hoàn vượt số tiền yêu cầu.");
      }
      const now = new Date();
      if (body.method === "escrow") {
        const deduction = await tx.partner_escrow_deductions.create({
          data: {
            partner_id: claim.partner_id,
            type: "refund_advance",
            case_code: code("KT"),
            amount: body.amount,
            final_amount: body.amount,
            status: "applied",
            reason: `Hoàn tiền cho khách, đơn ${claim.order_code}`,
            order_code: claim.order_code,
            applied_at: now,
            created_by: user.id,
            created_at: now,
            updated_at: now,
          },
        });
        await this.book(tx, claim.partner_id, {
          type: "deduction",
          amount: -body.amount,
          reason: deduction.reason,
          orderCode: claim.order_code,
          reference: deduction.case_code,
          deductionId: deduction.id,
          actorId: user.id,
        });
      }
      return tx.partner_refund_claims.update({
        where: { id: claim.id },
        data: {
          status: "resolved",
          resolved_at: now,
          resolved_by: user.id,
          refund_method: body.method,
          refunded_amount: body.amount,
          refund_note: body.note,
          updated_at: now,
        },
        include: { partners: { select: { name: true } } },
      });
    });
    return this.claimDto(row);
  }

  async cancelClaim(id: number) {
    const now = new Date();
    const done = await this.prisma.partner_refund_claims.updateMany({
      where: { id: BigInt(id), status: "open" },
      data: { status: "cancelled", updated_at: now },
    });
    if (done.count === 0) throw apiError(409, "claim_not_open", "Chỉ huỷ được yêu cầu đang mở.");
    return { id };
  }
}
