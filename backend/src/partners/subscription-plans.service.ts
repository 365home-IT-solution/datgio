import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Các kỳ được mua một lần (như `config/subscription.php` của 365sport) */
export const PERIOD_OPTIONS = [1, 3, 6, 9, 12] as const;

/** Tính năng được bật tắt theo gói (khoá → tên hiển thị); thêm tính năng mới thì thêm ở đây */
export const PLAN_FEATURES = {
  courts: "Sân và chi nhánh",
  bookings: "Đặt sân và lịch sân",
  price_boards: "Bảng giá nâng cao",
  coupons: "Mã giảm giá",
  promotions: "Khuyến mãi",
  packages: "Gói nhiều buổi",
  warehouse: "Kho và thuê dụng cụ",
  camera: "Camera an ninh",
  staff_accounts: "Tài khoản nhân viên",
  staff_permissions: "Phân quyền chi nhánh cho nhân viên",
  staff_roles: "Vai trò cho nhân viên",
  audit_logs: "Nhật ký thao tác",
  reports: "Báo cáo",
  corporate: "Khách doanh nghiệp",
  sepay_auto_confirm: "Tự xác nhận chuyển khoản (SePay)",
} as const;
export type PlanFeature = keyof typeof PLAN_FEATURES;
const FEATURE_KEYS = Object.keys(PLAN_FEATURES) as [PlanFeature, ...PlanFeature[]];

export const matrixBody = z.object({
  plans: z
    .array(
      z.object({
        id: z.number().int().positive(),
        maxBranches: z.number().int().min(1).max(10_000).nullable(),
        features: z.array(z.enum(FEATURE_KEYS)).max(FEATURE_KEYS.length),
      }),
    )
    .max(200),
});

export const planBody = z.object({
  /** Mã gói dạng slug; bỏ trống thì tự sinh từ tên khi tạo, giữ nguyên khi sửa */
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug chỉ gồm chữ thường, số và gạch ngang.")
    .max(50)
    .nullish(),
  /** Gói nổi bật ở trang chọn gói */
  isHighlighted: z.boolean().default(false),
  /** Tính năng quảng cáo thêm (chữ tự do, hiện trên thẻ gói, không bật tắt gì) */
  extraFeatures: z.array(z.string().trim().min(1).max(150)).max(20).default([]),
  /** Giá thêm trang landing riêng (đồng); null là không bán */
  landingAddonPrice: z.number().int().min(0).max(10_000_000_000).nullish(),
  name: z.string().trim().min(1, "Vui lòng nhập tên gói.").max(255),
  description: z.string().trim().max(2000).nullish(),
  /** Giá một kỳ (đồng); 0 là gói chưa cấu hình phí: khách gửi yêu cầu, công ty báo số tiền */
  priceVnd: z.number().int().min(0).max(10_000_000_000),
  /** Một kỳ dài bao nhiêu tháng */
  periodMonths: z.number().int().min(1).max(12).default(1),
  /** Số tháng tặng dùng thử khi duyệt đăng ký (0 = dùng mặc định của hệ thống) */
  trialMonths: z.number().int().min(0).max(24).default(0),
  /** % giảm theo số kỳ mua (khoá là 1, 3, 6, 9, 12) */
  periodDiscounts: z.record(z.string(), z.number().int().min(0).max(100)).default({}),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  /** Số chi nhánh tối đa; null là không giới hạn */
  maxBranches: z.number().int().min(1).max(10_000).nullish(),
  /** Không gửi thì giữ nguyên (tạo mới: dùng mọi tính năng); sửa hàng loạt ở ma trận tính năng */
  features: z.array(z.enum(FEATURE_KEYS)).optional(),
});
export type PlanBody = z.infer<typeof planBody>;

type Row = Prisma.subscription_plansGetPayload<object>;

const discountsOf = (row: Row): Record<string, number> => {
  const raw = row.period_discounts;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) =>
      typeof value === "number" ? [[key, value]] : [],
    ),
  );
};

/** Số tiền mua `periods` kỳ = giá × số kỳ, trừ % ưu đãi của kỳ đó */
export function amountFor(row: Row, periods: number): number {
  const percent = Math.max(0, Math.min(100, discountsOf(row)[String(periods)] ?? 0));
  return Math.round((Number(row.price_vnd) * periods * (100 - percent)) / 100);
}

export const featuresOf = (row: Row): PlanFeature[] =>
  Array.isArray(row.features)
    ? (row.features.filter(
        (key) => typeof key === "string" && key in PLAN_FEATURES,
      ) as PlanFeature[])
    : [];

/** Phần mở rộng của gói lưu trong cột `support_info` (JSON), không cần cột riêng */
const extrasOf = (row: Row) => {
  const raw = row.support_info;
  const info = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const extra = (info as Record<string, unknown>).extraFeatures;
  const landing = (info as Record<string, unknown>).landingAddonPrice;
  return {
    isHighlighted: (info as Record<string, unknown>).isHighlighted === true,
    extraFeatures: Array.isArray(extra)
      ? extra.filter((item): item is string => typeof item === "string")
      : [],
    landingAddonPrice: typeof landing === "number" ? landing : null,
  };
};

export const toPlanDto = (row: Row) => ({
  id: Number(row.id),
  slug: row.code,
  ...extrasOf(row),
  name: row.name,
  description: row.description,
  priceVnd: Number(row.price_vnd),
  periodMonths: row.period_months,
  trialMonths: row.trial_months,
  periodDiscounts: discountsOf(row),
  isDefault: row.is_default,
  isActive: row.is_active,
  sortOrder: Number(row.sort_order),
  maxBranches: row.max_branches,
  features: featuresOf(row),
  featureLabels: featuresOf(row).map((key) => PLAN_FEATURES[key]),
  periods: PERIOD_OPTIONS.map((periods) => ({
    periods,
    months: periods * row.period_months,
    originalVnd: Number(row.price_vnd) * periods,
    discountPercent: discountsOf(row)[String(periods)] ?? 0,
    amountVnd: amountFor(row, periods),
  })),
});

const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Gói dịch vụ của đối tác (như `PartnerPlan` của 365sport): bán theo kỳ 1/3/6/9/12 tháng, có % ưu đãi theo số kỳ */
@Injectable()
export class SubscriptionPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(activeOnly = false) {
    const rows = await this.prisma.subscription_plans.findMany({
      where: activeOnly ? { is_active: true } : {},
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    return rows.map(toPlanDto);
  }

  /** Gói mặc định (khách đăng ký không chọn gói): gói đang bán được đánh dấu mặc định, không có thì gói đầu tiên đang bán */
  async defaultPlan() {
    const active = await this.prisma.subscription_plans.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    return active.find((row) => row.is_default) ?? active[0] ?? null;
  }

  async save(id: number | null, body: PlanBody) {
    const supportInfo = {
      isHighlighted: body.isHighlighted,
      extraFeatures: body.extraFeatures,
      landingAddonPrice: body.landingAddonPrice ?? null,
    };
    const data = {
      support_info: supportInfo,
      name: body.name,
      description: body.description ?? null,
      price_vnd: body.priceVnd,
      period_months: body.periodMonths,
      trial_months: body.trialMonths,
      period_discounts: body.periodDiscounts,
      is_default: body.isDefault,
      is_active: body.isActive,
      sort_order: body.sortOrder,
      ...(body.maxBranches !== undefined && { max_branches: body.maxBranches }),
      ...(body.features !== undefined && { features: body.features }),
      updated_at: new Date(),
    };
    const row = await this.prisma.$transaction(async (tx) => {
      const saved =
        id === null
          ? await tx.subscription_plans.create({
              data: {
                features: [...FEATURE_KEYS],
                ...data,
                code: await this.newCode(tx, body.slug || body.name),
                created_at: new Date(),
              },
            })
          : await tx.subscription_plans
              .update({
                where: { id: BigInt(id) },
                data: { ...data, ...(body.slug && { code: body.slug }) },
              })
              .catch((error: unknown) => {
                if (
                  error instanceof Prisma.PrismaClientKnownRequestError &&
                  error.code === "P2002"
                ) {
                  throw apiError(409, "slug_taken", "Slug này đã được gói khác dùng.");
                }
                throw apiError(404, "not_found", "Không tìm thấy gói dịch vụ.");
              });
      // Chỉ một gói mặc định
      if (body.isDefault) {
        await tx.subscription_plans.updateMany({
          where: { id: { not: saved.id }, is_default: true },
          data: { is_default: false },
        });
      }
      return saved;
    });
    return toPlanDto(row);
  }

  /** Ma trận tính năng: mỗi gói một hàng với số chi nhánh tối đa và các tính năng đang bật */
  async matrix() {
    const plans = await this.list();
    return {
      features: Object.entries(PLAN_FEATURES).map(([key, label]) => ({ key, label })),
      plans: plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        isActive: plan.isActive,
        maxBranches: plan.maxBranches,
        features: plan.features,
      })),
    };
  }

  async saveMatrix(body: z.infer<typeof matrixBody>) {
    const ids = body.plans.map((plan) => BigInt(plan.id));
    const found = await this.prisma.subscription_plans.count({ where: { id: { in: ids } } });
    if (found !== new Set(ids).size) throw apiError(404, "not_found", "Có gói không tồn tại.");
    const now = new Date();
    await this.prisma.$transaction(
      body.plans.map((plan) =>
        this.prisma.subscription_plans.update({
          where: { id: BigInt(plan.id) },
          data: { max_branches: plan.maxBranches, features: plan.features, updated_at: now },
        }),
      ),
    );
    return this.matrix();
  }

  async remove(id: number) {
    const used = await this.prisma.partner_subscriptions.count({ where: { plan_id: BigInt(id) } });
    const paid = await this.prisma.subscription_payments.count({ where: { plan_id: BigInt(id) } });
    if (used + paid > 0) {
      throw apiError(
        409,
        "plan_in_use",
        "Gói đã có đối tác dùng hoặc có giao dịch, chỉ tắt bán được (bỏ chọn Đang bán).",
      );
    }
    const done = await this.prisma.subscription_plans.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "not_found", "Không tìm thấy gói dịch vụ.");
    return { ok: true };
  }

  private async newCode(tx: Prisma.TransactionClient, name: string) {
    const base = slugify(name).slice(0, 40) || "goi";
    let code = base;
    for (let n = 2; await tx.subscription_plans.count({ where: { code } }); n++) {
      code = `${base}-${n}`;
    }
    return code;
  }
}
