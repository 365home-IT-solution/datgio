import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../rooms/values.js";
import { normalizePhone } from "../auth/credentials.js";

export const planBody = z.object({
  courtId: zId,
  /** Một số sân chơi của chi nhánh; bỏ trống là mọi sân chơi của chi nhánh */
  unitIds: z.array(zId).max(100).default([]),
  name: z.string().trim().min(1, "Nhập tên gói.").max(255),
  sessionsCount: z.number().int().min(1, "Số buổi tối thiểu 1.").max(1000),
  price: z.number().int().min(0).max(1_000_000_000),
  /** Số ngày dùng được kể từ lúc mua; bỏ trống là không hết hạn */
  validityDays: z.number().int().min(1).max(3650).nullable().optional(),
  isActive: z.boolean().default(true),
});
export type PlanInput = z.infer<typeof planBody>;

export const planQuery = z.object({
  courtId: zId.optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
});

/** Bán gói cho khách: chọn khách đã đăng ký hoặc nhập họ tên và số điện thoại */
export const sellBody = z
  .object({
    planId: zId,
    customerId: z.string().uuid().optional(),
    buyerName: z.string().trim().max(255).optional(),
    buyerPhone: z.string().trim().max(20).optional(),
    /** Số tiền đã thu; bỏ trống là thu đủ giá gói */
    pricePaid: z.number().int().min(0).max(1_000_000_000).optional(),
  })
  .refine((body) => body.customerId || (body.buyerName && body.buyerPhone), {
    message: "Chọn khách hoặc nhập họ tên và số điện thoại.",
    path: ["buyerPhone"],
  });

export const soldQuery = zPage.extend({
  status: z.enum(["valid", "used", "expired", "all"]).default("valid"),
  q: z.string().trim().max(100).optional(),
});

type PlanRow = Prisma.court_package_plansGetPayload<{
  include: { courts: { select: { name: true } } };
}>;
type PackageRow = Prisma.court_customer_packagesGetPayload<{
  include: { courts: { select: { name: true } } };
}>;

/** Số nguyên dương trong JSON; rỗng hoặc sai dạng thì coi như mọi sân chơi */
export function parseUnitIds(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.flatMap((item) => (Number.isInteger(item) && item > 0 ? [item as number] : []));
  return ids.length > 0 ? ids : null;
}

/** Gói còn dùng được: còn buổi và chưa hết hạn */
export const isValidPackage = (row: { sessions_remaining: number; expires_at: Date | null }) =>
  row.sessions_remaining > 0 && (row.expires_at === null || row.expires_at.getTime() > Date.now());

/**
 * Gói nhiều buổi (như `PackagePlan` và `CustomerPackage` của 365sport): admin tạo gói bán sẵn cho một chi nhánh hoặc một số sân
 * chơi của chi nhánh; bán cho khách thì gói giữ bản chụp phạm vi, số buổi và hạn tại lúc bán, nên sửa gói về sau không đổi gói khách
 * đã mua. `sessions_remaining` là nguồn sự thật cho "còn dùng được không".
 */
@Injectable()
export class CourtPackagesService {
  constructor(private readonly prisma: PrismaService) {}

  private planDto(row: PlanRow) {
    return {
      id: Number(row.id),
      courtId: Number(row.court_id),
      courtName: row.courts.name,
      unitIds: parseUnitIds(row.unit_ids) ?? [],
      name: row.name,
      sessionsCount: row.sessions_count,
      price: Number(row.price),
      validityDays: row.validity_days,
      isActive: row.is_active,
    };
  }

  private packageDto(row: PackageRow) {
    return {
      id: Number(row.id),
      planId: row.plan_id === null ? null : Number(row.plan_id),
      courtId: Number(row.court_id),
      courtName: row.courts.name,
      unitIds: parseUnitIds(row.unit_ids) ?? [],
      name: row.name,
      buyerName: row.buyer_name,
      buyerPhone: row.buyer_phone,
      sessionsTotal: row.sessions_total,
      sessionsRemaining: row.sessions_remaining,
      pricePaid: Number(row.price_paid),
      purchasedAt: row.purchased_at.toISOString(),
      expiresAt: row.expires_at?.toISOString() ?? null,
      saleChannel: row.sale_channel,
      valid: isValidPackage(row),
    };
  }

  private readonly planInclude = { courts: { select: { name: true } } } as const;

  /* ---------- Gói bán sẵn ---------- */

  async listPlans(query: z.infer<typeof planQuery>, publicOnly = false) {
    const rows = await this.prisma.court_package_plans.findMany({
      where: {
        ...(query.courtId && { court_id: BigInt(query.courtId) }),
        ...(publicOnly || query.status === "active" ? { is_active: true } : {}),
        ...(!publicOnly && query.status === "inactive" && { is_active: false }),
        ...(publicOnly && { courts: { is_active: true, deleted_at: null } }),
      },
      orderBy: { id: "desc" },
      include: this.planInclude,
    });
    return { items: rows.map((row) => this.planDto(row)) };
  }

  private async assertScope(input: PlanInput) {
    const court = await this.prisma.courts.findFirst({
      where: { id: BigInt(input.courtId), deleted_at: null },
      select: { id: true, partner_id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    if (input.unitIds.length > 0) {
      const count = await this.prisma.court_units.count({
        where: { court_id: court.id, id: { in: input.unitIds.map(BigInt) } },
      });
      if (count !== new Set(input.unitIds).size) {
        throw apiError(400, "unit_not_found", "Có sân chơi không thuộc sân đã chọn.");
      }
    }
    return court;
  }

  private planData(input: PlanInput) {
    return {
      court_id: BigInt(input.courtId),
      unit_ids: input.unitIds.length > 0 ? [...new Set(input.unitIds)] : undefined,
      name: input.name,
      sessions_count: input.sessionsCount,
      price: input.price,
      validity_days: input.validityDays ?? null,
      is_active: input.isActive,
      updated_at: new Date(),
    };
  }

  async createPlan(input: PlanInput) {
    const court = await this.assertScope(input);
    const created = await this.prisma.court_package_plans.create({
      data: { ...this.planData(input), partner_id: court.partner_id },
      include: this.planInclude,
    });
    return this.planDto(created);
  }

  async updatePlan(id: number, input: PlanInput) {
    const found = await this.prisma.court_package_plans.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "package_plan_not_found", "Không tìm thấy gói.");
    const court = await this.assertScope(input);
    const updated = await this.prisma.court_package_plans.update({
      where: { id: found.id },
      data: {
        ...this.planData(input),
        partner_id: court.partner_id,
        // Bỏ trống sân chơi là mọi sân chơi: xoá giới hạn cũ
        unit_ids: input.unitIds.length > 0 ? [...new Set(input.unitIds)] : (null as never),
      },
      include: this.planInclude,
    });
    return this.planDto(updated);
  }

  async deletePlan(id: number) {
    const found = await this.prisma.court_package_plans.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "package_plan_not_found", "Không tìm thấy gói.");
    // Gói khách đã mua giữ nguyên (khoá ngoại SET NULL)
    await this.prisma.court_package_plans.delete({ where: { id: found.id } });
    return { id };
  }

  /* ---------- Bán gói ---------- */

  async sell(user: AuthUser, input: z.infer<typeof sellBody>) {
    const plan = await this.prisma.court_package_plans.findUnique({
      where: { id: BigInt(input.planId) },
    });
    if (!plan) throw apiError(404, "package_plan_not_found", "Không tìm thấy gói.");
    if (!plan.is_active) {
      throw apiError(409, "package_plan_inactive", "Gói đang tắt, bật lên rồi bán.");
    }
    let customerId: string | null = null;
    let name = input.buyerName ?? "";
    let phone = input.buyerPhone ?? "";
    if (input.customerId) {
      const customer = await this.prisma.customers.findFirst({
        where: { id: input.customerId, deleted_at: null },
        select: { id: true, full_name: true, phone: true },
      });
      if (!customer) throw apiError(404, "customer_not_found", "Không tìm thấy khách hàng.");
      customerId = customer.id;
      name = customer.full_name ?? name;
      phone = customer.phone ?? phone;
    }
    const normalized = normalizePhone(phone);
    if (!normalized) throw apiError(400, "phone_invalid", "Số điện thoại không hợp lệ.");
    if (!name.trim()) throw apiError(400, "buyer_required", "Nhập họ tên người mua.");
    // Số điện thoại trùng khách đã đăng ký thì gắn gói vào tài khoản đó
    if (!customerId) {
      const known = await this.prisma.customers.findFirst({
        where: { phone: normalized, deleted_at: null },
        select: { id: true },
      });
      customerId = known?.id ?? null;
    }
    const now = new Date();
    const created = await this.prisma.court_customer_packages.create({
      data: {
        plan_id: plan.id,
        partner_id: plan.partner_id,
        customer_id: customerId,
        buyer_phone: normalized,
        buyer_name: name.trim(),
        court_id: plan.court_id,
        unit_ids: parseUnitIds(plan.unit_ids) ?? undefined,
        name: plan.name,
        sessions_total: plan.sessions_count,
        sessions_remaining: plan.sessions_count,
        price_paid: input.pricePaid ?? Number(plan.price),
        purchased_at: now,
        expires_at: plan.validity_days
          ? new Date(now.getTime() + plan.validity_days * 86_400_000)
          : null,
        sale_channel: "admin",
        created_by: user.id,
      },
      include: { courts: { select: { name: true } } },
    });
    return this.packageDto(created);
  }

  async listSold(query: z.infer<typeof soldQuery>) {
    const now = new Date();
    const where: Prisma.court_customer_packagesWhereInput = {
      ...(query.status === "valid" && {
        sessions_remaining: { gt: 0 },
        OR: [{ expires_at: null }, { expires_at: { gt: now } }],
      }),
      ...(query.status === "used" && { sessions_remaining: 0 }),
      ...(query.status === "expired" && {
        sessions_remaining: { gt: 0 },
        expires_at: { lte: now },
      }),
      ...(query.q && {
        OR: [
          { buyer_name: { contains: query.q, mode: "insensitive" as const } },
          { buyer_phone: { contains: query.q } },
          { name: { contains: query.q, mode: "insensitive" as const } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.court_customer_packages.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { courts: { select: { name: true } } },
      }),
      this.prisma.court_customer_packages.count({ where }),
    ]);
    return {
      items: rows.map((row) => this.packageDto(row)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /* ---------- Khách ---------- */

  /** Gói của tôi (theo tài khoản hoặc số điện thoại đã đăng ký), sắp hết hạn trước */
  async mine(user: AuthUser) {
    const customer = await this.prisma.customers.findUnique({
      where: { id: user.id },
      select: { phone: true },
    });
    const rows = await this.prisma.court_customer_packages.findMany({
      where: {
        OR: [
          { customer_id: user.id },
          ...(customer?.phone ? [{ buyer_phone: customer.phone, customer_id: null }] : []),
        ],
      },
      orderBy: [{ expires_at: { sort: "asc", nulls: "last" } }, { id: "desc" }],
      include: { courts: { select: { name: true } } },
    });
    return { items: rows.map((row) => this.packageDto(row)) };
  }
}
