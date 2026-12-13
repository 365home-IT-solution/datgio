import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { allowedCourtIds } from "../access/court-scope.js";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const MAX_COUPONS = 5;

export const couponCodes = z
  .array(z.string().trim().min(1).max(50))
  .max(MAX_COUPONS, `Tối đa ${MAX_COUPONS} mã giảm giá.`)
  .optional();

const money = z.number().int().min(0).max(1_000_000_000);

export const couponBody = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,50}$/, "Mã chỉ gồm chữ và số, 2 đến 50 ký tự."),
    name: z.string().trim().min(1, "Nhập tên mã.").max(255),
    description: z.string().trim().max(500).nullable().optional(),
    type: z.enum(["percentage", "fixed"]),
    value: money,
    applyType: z.enum(["all_courts", "specific_court", "specific_slot"]).default("all_courts"),
    courtId: z.number().int().positive().nullable().optional(),
    timeSlotIds: z.array(z.number().int().positive()).max(200).optional(),
    minOrderValue: money.nullable().optional(),
    maxDiscount: money.nullable().optional(),
    usageLimit: z.number().int().min(1).max(1_000_000).nullable().optional(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }).nullable().optional(),
    isActive: z.boolean().default(true),
    /** Mã cá nhân: chỉ khách này dùng được */
    customerId: z.string().uuid().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "percentage" && value.value > 100) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Phần trăm tối đa 100." });
    }
    if (value.applyType !== "all_courts" && !value.courtId) {
      ctx.addIssue({ code: "custom", path: ["courtId"], message: "Chọn sân áp dụng." });
    }
    if (value.applyType === "specific_slot" && !value.timeSlotIds?.length) {
      ctx.addIssue({ code: "custom", path: ["timeSlotIds"], message: "Chọn khung giờ áp dụng." });
    }
    if (value.endAt && new Date(value.endAt) <= new Date(value.startAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "Ngày kết thúc phải sau ngày bắt đầu.",
      });
    }
  });
export type CouponInput = z.infer<typeof couponBody>;

export const couponListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
});

export const couponCheckBody = z.object({
  codes: z.array(z.string().trim().min(1).max(50)).min(1).max(MAX_COUPONS),
  courtId: z.number().int().positive(),
  timeSlotIds: z.array(z.number().int().positive()).max(20).default([]),
  amount: z.number().int().min(0),
});

type CouponRow = Prisma.court_couponsGetPayload<{
  include: { court_coupon_slots: true; court_coupon_customers: true };
}>;

export type AppliedCoupon = {
  id: number;
  code: string;
  name: string;
  type: string;
  value: number;
  discountAmount: number;
};

/** Như `Coupon::calculateDiscount`: % hoặc tiền, chặn bởi mức giảm tối đa và không vượt quá số tiền */
export function couponDiscount(
  coupon: { type: string; value: number; maxDiscount: number | null },
  amount: number,
): number {
  let discount = coupon.type === "percentage" ? (amount * coupon.value) / 100 : coupon.value;
  if (coupon.maxDiscount && discount > coupon.maxDiscount) discount = coupon.maxDiscount;
  return Math.max(0, Math.floor(Math.min(discount, amount)));
}

/**
 * Mã giảm giá đặt sân (như `Coupon` và `BookingController::applyMultipleCoupons` của 365sport). Mã chỉ giảm phần tiền khung
 * giờ; nhiều mã xếp phần trăm trước, tiền sau, mỗi mã tính trên số tiền còn lại. Mã cá nhân (gán khách) chỉ khách đó dùng.
 */
@Injectable()
export class CourtCouponsService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(row: CouponRow) {
    return {
      id: Number(row.id),
      code: row.code,
      name: row.name,
      description: row.description,
      type: row.type,
      value: Number(row.value),
      applyType: row.apply_type,
      courtId: row.court_id === null ? null : Number(row.court_id),
      timeSlotIds: row.court_coupon_slots.map((slot) => Number(slot.time_slot_id)),
      minOrderValue: row.min_order_value === null ? null : Number(row.min_order_value),
      maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
      usageLimit: row.usage_limit,
      usedCount: row.used_count,
      startAt: row.start_at?.toISOString() ?? null,
      endAt: row.end_at?.toISOString() ?? null,
      isActive: row.is_active,
      customerId: row.customer_id,
      assignedCustomerIds: row.court_coupon_customers.map((item) => item.customer_id),
    };
  }

  private readonly include = { court_coupon_slots: true, court_coupon_customers: true } as const;

  /** Mã đang dùng được lúc này (bật, trong hạn) theo mã in hoa */
  private async usable(code: string) {
    const now = new Date();
    return this.prisma.court_coupons.findFirst({
      where: {
        code: code.toUpperCase(),
        is_active: true,
        AND: [
          { OR: [{ start_at: null }, { start_at: { lte: now } }] },
          { OR: [{ end_at: null }, { end_at: { gte: now } }] },
        ],
      },
      include: this.include,
    });
  }

  /** Kiểm tra một mã với đơn: lỗi báo bằng tiếng Việt như `validateOneCoupon` */
  private assertApplicable(
    coupon: CouponRow,
    code: string,
    ctx: {
      courtId: bigint;
      /** `null`: chưa biết khung giờ (xem trước giá), mã theo khung giờ chỉ kiểm tra sân */
      timeSlotIds: bigint[] | null;
      customerId: string | null;
      amount: number;
    },
  ) {
    const fail = (message: string) => apiError(422, "coupon_invalid", message);
    const restricted = coupon.customer_id !== null || coupon.court_coupon_customers.length > 0;
    if (restricted) {
      const owns =
        ctx.customerId !== null &&
        (coupon.customer_id === ctx.customerId ||
          coupon.court_coupon_customers.some((item) => item.customer_id === ctx.customerId));
      if (!owns) throw fail(`Mã "${code}" không thuộc về tài khoản của bạn.`);
    }
    if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
      throw fail(`Mã "${code}" đã hết lượt sử dụng.`);
    }
    if (coupon.min_order_value && ctx.amount < Number(coupon.min_order_value)) {
      throw fail(
        `Mã "${code}" yêu cầu đơn hàng tối thiểu ${Number(coupon.min_order_value).toLocaleString("vi-VN")}đ.`,
      );
    }
    const applicable =
      coupon.apply_type === "all_courts" ||
      (coupon.apply_type === "specific_court" && coupon.court_id === ctx.courtId) ||
      (coupon.apply_type === "specific_slot" &&
        coupon.court_id === ctx.courtId &&
        (ctx.timeSlotIds === null ||
          coupon.court_coupon_slots.some((slot) => ctx.timeSlotIds?.includes(slot.time_slot_id))));
    if (!applicable) throw fail(`Mã "${code}" không áp dụng cho sân hoặc khung giờ này.`);
  }

  /**
   * Tính giảm giá của các mã cho một đơn có `amount` tiền khung giờ. Trả số tiền giảm và các mã đã áp (kèm `id` để tăng
   * lượt dùng khi tạo đơn).
   */
  async apply(
    codes: string[] | undefined,
    ctx: {
      courtId: bigint;
      /** `null`: chưa biết khung giờ (xem trước giá), mã theo khung giờ chỉ kiểm tra sân */
      timeSlotIds: bigint[] | null;
      customerId: string | null;
      amount: number;
    },
  ): Promise<{ discount: number; applied: AppliedCoupon[] }> {
    const unique = [...new Set((codes ?? []).map((code) => code.trim().toUpperCase()))].filter(
      Boolean,
    );
    if (unique.length === 0) return { discount: 0, applied: [] };
    const coupons: CouponRow[] = [];
    for (const code of unique) {
      const coupon = await this.usable(code);
      if (!coupon) {
        throw apiError(422, "coupon_invalid", `Mã "${code}" không tồn tại hoặc đã hết hạn.`);
      }
      this.assertApplicable(coupon, code, ctx);
      coupons.push(coupon);
    }
    coupons.sort((a, b) => Number(b.type === "percentage") - Number(a.type === "percentage"));
    let remaining = ctx.amount;
    let total = 0;
    const applied: AppliedCoupon[] = [];
    for (const coupon of coupons) {
      if (remaining <= 0) break;
      const discount = couponDiscount(
        {
          type: coupon.type,
          value: Number(coupon.value),
          maxDiscount: coupon.max_discount === null ? null : Number(coupon.max_discount),
        },
        remaining,
      );
      remaining -= discount;
      total += discount;
      applied.push({
        id: Number(coupon.id),
        code: coupon.code,
        name: coupon.name,
        type: coupon.type,
        value: Number(coupon.value),
        discountAmount: discount,
      });
    }
    return { discount: total, applied };
  }

  /** Tăng lượt dùng trong transaction tạo đơn; hết lượt giữa chừng thì từ chối để không vượt giới hạn */
  async consume(tx: Prisma.TransactionClient, applied: AppliedCoupon[]) {
    for (const coupon of applied) {
      const changed = await tx.$executeRaw`
        update court_coupons set used_count = used_count + 1
        where id = ${BigInt(coupon.id)} and (usage_limit is null or used_count < usage_limit)`;
      if (changed === 0) {
        throw apiError(422, "coupon_invalid", `Mã "${coupon.code}" đã hết lượt sử dụng.`);
      }
    }
  }

  /**
   * `POST /court-coupons/check`: báo trước số tiền giảm của các mã, không tạo đơn, không tăng lượt dùng. Như 365sport, mã
   * theo khung giờ chỉ kiểm tra được khi tạo đơn.
   */
  async check(user: AuthUser | null, body: z.infer<typeof couponCheckBody>) {
    const result = await this.apply(body.codes, {
      courtId: BigInt(body.courtId),
      timeSlotIds: body.timeSlotIds.length ? body.timeSlotIds.map(BigInt) : null,
      customerId: user?.kind === "customer" ? user.id : null,
      amount: body.amount,
    });
    return {
      coupons: result.applied.map((coupon) => ({
        code: coupon.code,
        name: coupon.name,
        type: coupon.type,
        value: coupon.value,
        discountAmount: coupon.discountAmount,
      })),
      discountAmount: result.discount,
      finalAmount: Math.max(0, body.amount - result.discount),
    };
  }

  /**
   * `GET /court-coupons/mine`: mã của khách (gán riêng hoặc qua danh sách gán). Mặc định chỉ các mã còn dùng được (cho
   * bước đặt sân); `all` trả cả mã hết hạn, đã tắt, hết lượt, chưa đến ngày kèm `state` để hiện nhãn trạng thái như ví mã
   * của 365sport. Hết hạn gần nhất trước.
   */
  async mine(user: AuthUser, all = false) {
    if (user.kind !== "customer") return { items: [] };
    const now = new Date();
    const rows = await this.prisma.court_coupons.findMany({
      where: {
        OR: [
          { customer_id: user.id },
          { court_coupon_customers: { some: { customer_id: user.id } } },
        ],
        ...(!all && {
          is_active: true,
          AND: [
            { OR: [{ start_at: null }, { start_at: { lte: now } }] },
            { OR: [{ end_at: null }, { end_at: { gte: now } }] },
          ],
        }),
      },
      include: this.include,
      orderBy: { end_at: { sort: "asc", nulls: "last" } },
    });
    const stateOf = (row: (typeof rows)[number]) =>
      !row.is_active
        ? "disabled"
        : row.end_at && row.end_at < now
          ? "expired"
          : row.usage_limit && row.used_count >= row.usage_limit
            ? "exhausted"
            : row.start_at && row.start_at > now
              ? "upcoming"
              : "usable";
    return {
      items: rows
        .map((row) => ({
          ...this.toDto(row),
          usageRemaining: row.usage_limit ? Math.max(0, row.usage_limit - row.used_count) : null,
          state: stateOf(row) as "usable" | "upcoming" | "expired" | "disabled" | "exhausted",
        }))
        .filter((item) => all || item.state === "usable"),
    };
  }

  /* ---------- Admin ---------- */

  /**
   * Nhân viên bị giới hạn cơ sở chỉ thấy và sửa mã gắn với sân của mình; mã áp mọi sân là của nền tảng nên không thấy
   * (như DataScope của 365sport).
   */
  private scopeWhere(): Prisma.court_couponsWhereInput {
    const ids = allowedCourtIds();
    return ids ? { court_id: { in: ids } } : {};
  }

  private assertCourtInScope(courtId: bigint | number | null | undefined) {
    const ids = allowedCourtIds();
    if (ids && (courtId === null || courtId === undefined || !ids.includes(BigInt(courtId)))) {
      throw apiError(
        403,
        "court_scope",
        "Bạn chỉ quản lý được mã giảm giá của cơ sở được phân quyền.",
      );
    }
  }

  async list(query: z.infer<typeof couponListQuery>) {
    const rows = await this.prisma.court_coupons.findMany({
      where: {
        ...this.scopeWhere(),
        ...(query.status === "active" && { is_active: true }),
        ...(query.status === "inactive" && { is_active: false }),
        ...(query.search && {
          OR: [
            { code: { contains: query.search, mode: "insensitive" as const } },
            { name: { contains: query.search, mode: "insensitive" as const } },
          ],
        }),
      },
      include: this.include,
      orderBy: { id: "desc" },
    });
    const courts = await this.prisma.courts.findMany({
      where: { id: { in: rows.flatMap((row) => (row.court_id ? [row.court_id] : [])) } },
      select: { id: true, name: true },
    });
    const names = new Map(courts.map((court) => [court.id, court.name]));
    return {
      items: rows.map((row) => ({
        ...this.toDto(row),
        courtName: row.court_id ? (names.get(row.court_id) ?? null) : null,
      })),
    };
  }

  private async row(id: number) {
    const row = await this.prisma.court_coupons.findUnique({
      where: { id: BigInt(id) },
      include: this.include,
    });
    if (!row) throw apiError(404, "coupon_not_found", "Không tìm thấy mã giảm giá.");
    this.assertCourtInScope(row.court_id);
    return row;
  }

  async get(id: number) {
    return this.toDto(await this.row(id));
  }

  private async assertRefs(input: CouponInput, ignoreId?: number) {
    const dup = await this.prisma.court_coupons.findUnique({
      where: { code: input.code },
      select: { id: true },
    });
    if (dup && Number(dup.id) !== ignoreId) {
      throw apiError(409, "coupon_code_taken", "Mã này đã tồn tại, chọn mã khác.");
    }
    if (input.courtId) {
      const court = await this.prisma.courts.findUnique({
        where: { id: BigInt(input.courtId) },
        select: { id: true },
      });
      if (!court) throw apiError(400, "court_not_found", "Không tìm thấy sân.");
    }
    if (input.customerId) {
      const customer = await this.prisma.customers.findFirst({
        where: { id: input.customerId, deleted_at: null },
        select: { id: true },
      });
      if (!customer) throw apiError(400, "customer_not_found", "Không tìm thấy khách hàng.");
    }
  }

  private data(input: CouponInput) {
    const scoped = input.applyType !== "all_courts";
    return {
      code: input.code,
      name: input.name,
      description: input.description || null,
      type: input.type,
      value: input.value,
      apply_type: input.applyType,
      court_id: scoped ? BigInt(input.courtId ?? 0) : null,
      min_order_value: input.minOrderValue ?? null,
      // Mã giảm theo số tiền không có mức giảm tối đa (khoá ô này như 365sport)
      max_discount: input.type === "percentage" ? (input.maxDiscount ?? null) : null,
      usage_limit: input.usageLimit ?? null,
      start_at: new Date(input.startAt),
      end_at: input.endAt ? new Date(input.endAt) : null,
      is_active: input.isActive,
      customer_id: input.customerId ?? null,
    };
  }

  private slots(input: CouponInput) {
    return input.applyType === "specific_slot"
      ? [...new Set(input.timeSlotIds ?? [])].map((id) => ({ time_slot_id: BigInt(id) }))
      : [];
  }

  async create(user: AuthUser, input: CouponInput) {
    this.assertCourtInScope(input.applyType === "all_courts" ? null : input.courtId);
    await this.assertRefs(input);
    const now = new Date();
    const created = await this.prisma.court_coupons.create({
      data: {
        ...this.data(input),
        created_by: user.id,
        created_at: now,
        updated_at: now,
        court_coupon_slots: { create: this.slots(input) },
      },
    });
    return this.get(Number(created.id));
  }

  async update(id: number, input: CouponInput) {
    await this.row(id);
    this.assertCourtInScope(input.applyType === "all_courts" ? null : input.courtId);
    await this.assertRefs(input, id);
    await this.prisma.$transaction([
      this.prisma.court_coupon_slots.deleteMany({ where: { coupon_id: BigInt(id) } }),
      this.prisma.court_coupons.update({
        where: { id: BigInt(id) },
        data: {
          ...this.data(input),
          updated_at: new Date(),
          court_coupon_slots: { create: this.slots(input) },
        },
      }),
    ]);
    return this.get(id);
  }

  /** Mã đã có người dùng thì không xoá được, chỉ tắt (như 365sport) */
  async remove(id: number) {
    const row = await this.row(id);
    if (row.used_count > 0) {
      throw apiError(
        409,
        "coupon_used",
        "Mã này đã được sử dụng nên không xoá được. Hãy tắt mã thay vì xoá.",
      );
    }
    await this.prisma.court_coupons.delete({ where: { id: BigInt(id) } });
    return { id };
  }
}
