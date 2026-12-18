import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

const VN_OFFSET = "+07:00";
const zMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Tháng phải dạng YYYY-MM.");

export const settlementQuery = zPage.extend({
  month: zMonth.optional(),
  status: z.enum(["pending", "paid"]).optional(),
  partnerId: z.string().uuid().optional(),
});
export const generateBody = z.object({ month: zMonth, partnerId: z.string().uuid().optional() });
export const adjustBody = z.object({
  amount: z.number().int().min(-10_000_000_000).max(10_000_000_000),
  note: z.string().trim().max(500).nullish(),
});
export const payBody = z.object({
  method: z.enum(["transfer", "cash"]).default("transfer"),
  reference: z.string().trim().max(100).nullish(),
});
export const rateBody = z.object({
  rate: z
    .string()
    .trim()
    .regex(/^(\d{1,3}(\.\d{1,2})?%?)?$/, "Tỉ lệ dạng 10 hoặc 10%.")
    .refine((value) => value === "" || Number.parseFloat(value) <= 100, "Tỉ lệ không quá 100%."),
});

type Row = Prisma.court_partner_settlementsGetPayload<{
  include: { partners: { select: { name: true } } };
}>;

const toDto = (row: Row) => ({
  id: Number(row.id),
  partnerId: row.partner_id,
  partnerName: row.partners.name,
  month: row.month,
  orderCount: row.order_count,
  grossRevenue: Number(row.gross_revenue),
  refunds: Number(row.refunds),
  netRevenue: Number(row.net_revenue),
  commissionRate: Number(row.commission_rate),
  commissionAmount: Number(row.commission_amount),
  adjustmentAmount: Number(row.adjustment_amount),
  adjustmentNote: row.adjustment_note,
  amountDue: Number(row.amount_due),
  status: row.status as "pending" | "paid",
  paidAt: row.paid_at?.toISOString() ?? null,
  paymentMethod: row.payment_method,
  paymentReference: row.payment_reference,
});

/** `commission_rate` lưu chuỗi tự do ("10", "10%"): chỉ lấy phần số, tối đa 100, trống là 0 */
export function parseRate(rate: string | null): number {
  if (!rate?.trim()) return 0;
  const value = Number.parseFloat(rate.replace(/[^0-9.]/g, ""));
  return Number.isFinite(value) ? Math.min(100, value) : 0;
}

/** Mốc đầu tháng `YYYY-MM` theo giờ Việt Nam */
const monthStart = (month: string) => new Date(`${month}-01T00:00:00${VN_OFFSET}`);
const nextMonth = (month: string) => {
  const [year, index] = month.split("-").map(Number) as [number, number];
  return index === 12 ? `${year + 1}-01` : `${year}-${String(index + 1).padStart(2, "0")}`;
};

/**
 * Đối soát hoa hồng theo tháng (như PartnerSettlementService của 365sport). Thực thu của tháng gồm tiền các đơn đặt sân đã
 * nhận và đơn mua gói đã thanh toán; tháng của đơn tính theo ngày nhận tiền đầu tiên (không có thì ngày tạo). Hoàn tiền cho
 * khách trừ khỏi doanh thu. Hoa hồng = doanh thu ròng × tỉ lệ trong hợp đồng của đối tác. Bảng đã thu bị khoá; bảng chờ thu lập
 * lại được để tính lại hoặc điều chỉnh tay.
 */
@Injectable()
export class CourtSettlementsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Số liệu tháng của một đối tác, chưa lưu */
  async compute(partnerId: string, rateText: string | null, month: string) {
    const start = monthStart(month);
    const end = monthStart(nextMonth(month));
    const [booking] = await this.prisma.$queryRaw<
      { cnt: number; gross: bigint; refunds: bigint }[]
    >(Prisma.sql`
      select count(*)::int as cnt, coalesce(sum(paid), 0)::bigint as gross, coalesce(sum(refunds), 0)::bigint as refunds
      from (
        select b.paid_amount as paid,
          coalesce((select sum(r.amount) from court_booking_payments r
                    where r.booking_id = b.id and r.kind = 'refund' and r.status in ('paid', 'pending')), 0) as refunds,
          coalesce((select min(p.paid_at) from court_booking_payments p
                    where p.booking_id = b.id and p.kind = 'payment' and p.status = 'paid'), b.created_at) as at
        from court_bookings b
        join courts c on c.id = b.court_id
        where c.partner_id = ${partnerId}::uuid
          and b.status in ('confirmed', 'completed', 'no_show', 'cancelled')
          and b.paid_amount > 0
      ) t
      where at >= ${start} and at < ${end}`);
    const packages = await this.prisma.court_package_orders.aggregate({
      where: {
        partner_id: partnerId,
        status: "paid",
        OR: [
          { paid_at: { gte: start, lt: end } },
          { paid_at: null, created_at: { gte: start, lt: end } },
        ],
      },
      _count: { _all: true },
      _sum: { amount: true },
    });
    const gross = Number(booking?.gross ?? 0) + Number(packages._sum.amount ?? 0);
    const refunds = Number(booking?.refunds ?? 0);
    const net = Math.max(0, gross - refunds);
    const rate = parseRate(rateText);
    return {
      order_count: (booking?.cnt ?? 0) + packages._count._all,
      gross_revenue: gross,
      refunds,
      net_revenue: net,
      commission_rate: rate,
      commission_amount: Math.round((net * rate) / 100),
    };
  }

  /**
   * Hoa hồng từ các đối tác đã duyệt trong một tháng cho trang Tổng quan (như `CommissionSummaryService` của 365sport):
   * mỗi đối tác một dòng gồm doanh thu thực thu (trừ hoàn tiền), tỉ lệ và hoa hồng, chỉ gồm đối tác có doanh thu, hoa hồng
   * cao xếp trước. Số liệu tính trực tiếp từ đơn nên tháng đang chạy là số tạm tính; bảng đối soát chính thức lập sau
   * khi hết tháng.
   */
  async summary(month: string) {
    const partners = await this.prisma.partners.findMany({
      where: { verification_status: "approved", deleted_at: null },
      select: { id: true, name: true, commission_rate: true },
    });
    const rows = [];
    for (const partner of partners) {
      const figures = await this.compute(partner.id, partner.commission_rate, month);
      if (figures.net_revenue > 0) {
        rows.push({
          partnerId: partner.id,
          partnerName: partner.name,
          revenue: figures.net_revenue,
          rate: figures.commission_rate,
          commission: figures.commission_amount,
        });
      }
    }
    rows.sort(
      (a, b) => b.commission - a.commission || a.partnerName.localeCompare(b.partnerName, "vi"),
    );
    return {
      month,
      rows,
      totalRevenue: rows.reduce((sum, row) => sum + row.revenue, 0),
      totalCommission: rows.reduce((sum, row) => sum + row.commission, 0),
    };
  }

  /** Lập (hoặc tính lại) bảng đối soát tháng cho một đối tác; tháng chưa kết thúc hoặc bảng đã thu thì báo lỗi */
  async generate(partnerId: string, month: string, actorId: string | null) {
    if (monthStart(nextMonth(month)).getTime() > Date.now()) {
      throw apiError(
        422,
        "month_not_ended",
        "Tháng này chưa kết thúc, hãy đối soát sau ngày cuối tháng.",
      );
    }
    const partner = await this.prisma.partners.findFirst({
      where: { id: partnerId, deleted_at: null },
      select: { id: true, commission_rate: true },
    });
    if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${`settlement:${partnerId}:${month}`}))`;
      const existing = await tx.court_partner_settlements.findUnique({
        where: { partner_id_month: { partner_id: partnerId, month } },
      });
      if (existing?.status === "paid") {
        throw apiError(409, "already_paid", "Bảng đối soát này đã thu, không lập lại được.");
      }
      const figures = await this.compute(partnerId, partner.commission_rate, month);
      const adjustment = Number(existing?.adjustment_amount ?? 0);
      const data = {
        ...figures,
        amount_due: Math.max(0, figures.commission_amount + adjustment),
        status: "pending",
        updated_at: new Date(),
      };
      return tx.court_partner_settlements.upsert({
        where: { partner_id_month: { partner_id: partnerId, month } },
        create: { partner_id: partnerId, month, created_by: actorId ?? "system", ...data },
        update: data,
        include: { partners: { select: { name: true } } },
      });
    });
    return toDto(row);
  }

  /** Lập cho một đối tác, hoặc cho mọi đối tác đã duyệt (bảng không lập được thì ghi lý do, không dừng cả lượt) */
  async generateMany(month: string, partnerId: string | undefined, actorId: string) {
    if (partnerId)
      return { created: [await this.generate(partnerId, month, actorId)], skipped: [] };
    const partners = await this.prisma.partners.findMany({
      where: { verification_status: "approved", deleted_at: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const created: Awaited<ReturnType<CourtSettlementsService["generate"]>>[] = [];
    const skipped: { partnerId: string; name: string; reason: string }[] = [];
    for (const partner of partners) {
      try {
        created.push(await this.generate(partner.id, month, actorId));
      } catch (error) {
        const reason = (error as { response?: { message?: string } }).response?.message;
        if (!reason) throw error;
        skipped.push({ partnerId: partner.id, name: partner.name, reason });
      }
    }
    return { created, skipped };
  }

  /** Danh sách bảng đối soát; `ownPartnerId` khác null thì chỉ thấy của đối tác đó */
  async list(query: z.infer<typeof settlementQuery>, ownPartnerId: string | null = null) {
    const where: Prisma.court_partner_settlementsWhereInput = {
      ...(ownPartnerId
        ? { partner_id: ownPartnerId }
        : query.partnerId && { partner_id: query.partnerId }),
      ...(query.month && { month: query.month }),
      ...(query.status && { status: query.status }),
    };
    const [rows, total, due] = await Promise.all([
      this.prisma.court_partner_settlements.findMany({
        where,
        include: { partners: { select: { name: true } } },
        orderBy: [{ month: "desc" }, { partner_id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_partner_settlements.count({ where }),
      this.prisma.court_partner_settlements.aggregate({
        where: { ...where, status: "pending" },
        _sum: { amount_due: true },
      }),
    ]);
    return {
      items: rows.map(toDto),
      total,
      page: query.page,
      limit: query.limit,
      pendingAmount: Number(due._sum.amount_due ?? 0),
    };
  }

  /** Điều chỉnh tay (+/-) cho bảng chờ thu */
  async adjust(id: number, input: z.infer<typeof adjustBody>) {
    const found = await this.prisma.court_partner_settlements.findUnique({
      where: { id: BigInt(id) },
    });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy bảng đối soát.");
    if (found.status === "paid") {
      throw apiError(409, "already_paid", "Bảng đã thu, không điều chỉnh được.");
    }
    const row = await this.prisma.court_partner_settlements.update({
      where: { id: found.id },
      data: {
        adjustment_amount: input.amount,
        adjustment_note: input.note || null,
        amount_due: Math.max(0, Number(found.commission_amount) + input.amount),
        updated_at: new Date(),
      },
      include: { partners: { select: { name: true } } },
    });
    return toDto(row);
  }

  /** Ghi nhận đã thu hoa hồng; không xử lý trùng */
  async markPaid(id: number, input: z.infer<typeof payBody>) {
    const now = new Date();
    const done = await this.prisma.court_partner_settlements.updateMany({
      where: { id: BigInt(id), status: "pending" },
      data: {
        status: "paid",
        paid_at: now,
        payment_method: input.method,
        payment_reference: input.reference || null,
        updated_at: now,
      },
    });
    if (done.count === 0) {
      const exists = await this.prisma.court_partner_settlements.count({
        where: { id: BigInt(id) },
      });
      throw exists
        ? apiError(409, "already_paid", "Bảng này đã được thu trước đó.")
        : apiError(404, "not_found", "Không tìm thấy bảng đối soát.");
    }
    const row = await this.prisma.court_partner_settlements.findUniqueOrThrow({
      where: { id: BigInt(id) },
      include: { partners: { select: { name: true } } },
    });
    return toDto(row);
  }

  /** Đối tác và tỉ lệ hoa hồng trong hợp đồng (chuỗi tự do như bản cũ) */
  async partnerRates() {
    const rows = await this.prisma.partners.findMany({
      where: { deleted_at: null, verification_status: "approved" },
      select: { id: true, name: true, commission_rate: true },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      rate: row.commission_rate ?? "",
    }));
  }

  async setPartnerRate(partnerId: string, rate: string) {
    const done = await this.prisma.partners.updateMany({
      where: { id: partnerId, deleted_at: null },
      data: { commission_rate: rate || null, updated_at: new Date() },
    });
    if (done.count === 0) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    return { ok: true };
  }
}
