import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { slugify, zId } from "../rooms/values.js";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);
const name = z.string().trim().min(1, "Nhập tên.").max(255, "Tối đa 255 ký tự.");
const amount = z.number().min(0, "Số tiền không âm.").max(10_000_000_000);
const partnerId = z.string().uuid().nullish().default(null);

export const CATALOG_KINDS = [
  "departments",
  "positions",
  "salary-types",
  "allowance-types",
  "deduction-types",
] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];

const simple = z.object({ name, description: text(2000), isActive: z.boolean().default(true) });
const salaryType = simple.extend({
  partnerId,
  calcType: z.enum(["fixed", "piece_rate"]).default("fixed"),
  roomCleaningRate: amount.nullish().default(null),
  consultationRate: amount.nullish().default(null),
});
const adjustType = simple.extend({
  partnerId,
  calcType: z.enum(["fixed", "percentage"]).default("fixed"),
  defaultAmount: amount.default(0),
});
export const catalogBodies = {
  departments: simple,
  positions: simple,
  "salary-types": salaryType,
  "allowance-types": adjustType,
  "deduction-types": adjustType,
} as const;

const line = z.object({ typeId: zId, amount: amount.nullish().default(null) });
export const templateBody = z.object({
  partnerId,
  name,
  salaryTypeId: zId,
  baseAmount: amount.default(0),
  description: text(2000),
  isActive: z.boolean().default(true),
  allowances: z.array(line).max(50).default([]),
  deductions: z.array(line).max(50).default([]),
});

export const catalogQuery = z.object({ partnerId: z.string().uuid().optional() });

type Row = {
  id: bigint;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  partner_id?: string | null;
  calc_type?: string;
  default_amount?: Prisma.Decimal;
  room_cleaning_rate?: Prisma.Decimal | null;
  consultation_rate?: Prisma.Decimal | null;
};
type Delegate = {
  findMany(args: object): Promise<Row[]>;
  findFirst(args: object): Promise<Row | null>;
  create(args: { data: object }): Promise<Row>;
  update(args: { where: { id: bigint }; data: object }): Promise<Row>;
  delete(args: { where: { id: bigint } }): Promise<Row>;
};

const num = (value: Prisma.Decimal | null | undefined) => (value == null ? null : Number(value));
const TEMPLATE_INCLUDE = {
  salary_template_allowances: true,
  salary_template_deductions: true,
} satisfies Prisma.salary_templatesInclude;

/**
 * Danh mục nhân sự (như Department, Position, SalaryType, AllowanceType, DeductionType, SalaryTemplate của 365sport):
 * phòng ban và chức vụ dùng chung; loại lương, phụ cấp, khấu trừ và mẫu lương gắn với một đối tác hoặc dùng chung (không đối tác).
 */
@Injectable()
export class HrCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  private delegate(kind: CatalogKind): Delegate {
    const map = {
      departments: this.prisma.departments,
      positions: this.prisma.positions,
      "salary-types": this.prisma.salary_types,
      "allowance-types": this.prisma.allowance_types,
      "deduction-types": this.prisma.deduction_types,
    };
    return map[kind] as unknown as Delegate;
  }

  private async partnerNames(rows: { partner_id?: string | null }[]) {
    const ids = [...new Set(rows.map((row) => row.partner_id).filter((id): id is string => !!id))];
    if (!ids.length) return new Map<string, string>();
    const partners = await this.prisma.partners.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(partners.map((partner) => [partner.id, partner.name]));
  }

  private dto(row: Row, names: Map<string, string>, used: number) {
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      description: row.description,
      isActive: row.is_active,
      partnerId: row.partner_id ?? null,
      partnerName: row.partner_id ? (names.get(row.partner_id) ?? null) : null,
      calcType: row.calc_type ?? null,
      defaultAmount: num(row.default_amount),
      roomCleaningRate: num(row.room_cleaning_rate),
      consultationRate: num(row.consultation_rate),
      used,
    };
  }

  private async usage(kind: CatalogKind, ids: bigint[]) {
    const where = { in: ids };
    const field = {
      departments: () =>
        this.prisma.employees.groupBy({
          by: ["department_id"],
          where: { department_id: where },
          _count: { _all: true },
        }),
      positions: () =>
        this.prisma.employees.groupBy({
          by: ["position_id"],
          where: { position_id: where },
          _count: { _all: true },
        }),
      "salary-types": () =>
        this.prisma.employees.groupBy({
          by: ["salary_type_id"],
          where: { salary_type_id: where },
          _count: { _all: true },
        }),
      "allowance-types": () =>
        this.prisma.employee_allowances.groupBy({
          by: ["allowance_type_id"],
          where: { allowance_type_id: where },
          _count: { _all: true },
        }),
      "deduction-types": () =>
        this.prisma.employee_deductions.groupBy({
          by: ["deduction_type_id"],
          where: { deduction_type_id: where },
          _count: { _all: true },
        }),
    }[kind];
    const rows = (await field()) as unknown as Record<string, unknown>[];
    return new Map(
      rows.map((row) => {
        const key = Object.keys(row).find((k) => k.endsWith("_id")) ?? "";
        return [Number(row[key]), (row._count as { _all: number })._all];
      }),
    );
  }

  async list(kind: CatalogKind, query: z.infer<typeof catalogQuery>) {
    const rows = await this.delegate(kind).findMany({
      where: query.partnerId
        ? kind === "departments" || kind === "positions"
          ? {}
          : { OR: [{ partner_id: query.partnerId }, { partner_id: null }] }
        : {},
      orderBy: { name: "asc" },
    });
    const [names, used] = await Promise.all([
      this.partnerNames(rows),
      this.usage(
        kind,
        rows.map((row) => row.id),
      ),
    ]);
    return { items: rows.map((row) => this.dto(row, names, used.get(Number(row.id)) ?? 0)) };
  }

  private async uniqueSlug(kind: CatalogKind, base: string, partner: string | null, skip?: number) {
    const root = slugify(base) || "muc";
    for (let i = 0; i < 50; i++) {
      const slug = i === 0 ? root : `${root}-${i + 1}`;
      const clash = await this.delegate(kind).findFirst({
        where: {
          slug,
          ...(kind !== "departments" && kind !== "positions" && { partner_id: partner }),
          ...(skip && { NOT: { id: BigInt(skip) } }),
        },
      });
      if (!clash) return slug;
    }
    throw apiError(422, "slug_taken", "Không tạo được mã định danh, hãy đổi tên.");
  }

  private async assertPartner(partner: string | null) {
    if (!partner) return;
    const found = await this.prisma.partners.count({ where: { id: partner, deleted_at: null } });
    if (!found) throw apiError(422, "partner_not_found", "Không tìm thấy đối tác đã chọn.");
  }

  private data(kind: CatalogKind, body: Record<string, unknown>) {
    const base = {
      name: body.name as string,
      description: (body.description as string | null) ?? null,
      is_active: body.isActive as boolean,
      updated_at: new Date(),
    };
    if (kind === "departments" || kind === "positions") return base;
    const scoped = { ...base, partner_id: (body.partnerId as string | null) ?? null };
    if (kind === "salary-types") {
      return {
        ...scoped,
        calc_type: body.calcType as string,
        room_cleaning_rate:
          body.calcType === "piece_rate" ? (body.roomCleaningRate as number) : null,
        consultation_rate:
          body.calcType === "piece_rate" ? (body.consultationRate as number) : null,
      };
    }
    return {
      ...scoped,
      calc_type: body.calcType as string,
      default_amount: body.defaultAmount as number,
    };
  }

  async create(kind: CatalogKind, body: Record<string, unknown>) {
    const partner = (body.partnerId as string | null | undefined) ?? null;
    await this.assertPartner(partner);
    const slug = await this.uniqueSlug(kind, body.name as string, partner);
    const row = await this.delegate(kind).create({
      data: { ...this.data(kind, body), slug, created_at: new Date() },
    });
    return this.dto(row, await this.partnerNames([row]), 0);
  }

  async update(kind: CatalogKind, id: number, body: Record<string, unknown>) {
    const found = await this.delegate(kind).findFirst({ where: { id: BigInt(id) } });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy mục này.");
    const partner = (body.partnerId as string | null | undefined) ?? null;
    await this.assertPartner(partner);
    const row = await this.delegate(kind).update({
      where: { id: found.id },
      data: this.data(kind, body),
    });
    const used = await this.usage(kind, [row.id]);
    return this.dto(row, await this.partnerNames([row]), used.get(id) ?? 0);
  }

  async remove(kind: CatalogKind, id: number) {
    const used = await this.usage(kind, [BigInt(id)]);
    if ((used.get(id) ?? 0) > 0) {
      throw apiError(409, "in_use", "Mục này đang được nhân viên sử dụng. Hãy tắt thay vì xoá.");
    }
    if (kind === "salary-types") {
      const templates = await this.prisma.salary_templates.count({
        where: { salary_type_id: BigInt(id) },
      });
      if (templates > 0) {
        throw apiError(
          409,
          "in_use",
          "Loại lương đang được mẫu lương sử dụng. Hãy tắt thay vì xoá.",
        );
      }
    }
    await this.prisma.$transaction(async (tx) => {
      if (kind === "allowance-types") {
        await tx.salary_template_allowances.deleteMany({
          where: { allowance_type_id: BigInt(id) },
        });
      }
      if (kind === "deduction-types") {
        await tx.salary_template_deductions.deleteMany({
          where: { deduction_type_id: BigInt(id) },
        });
      }
    });
    await this.delegate(kind)
      .delete({ where: { id: BigInt(id) } })
      .catch(() => {
        throw apiError(404, "not_found", "Không tìm thấy mục này.");
      });
    return { id };
  }

  /* ---------- Mẫu lương ---------- */

  private templateDto(
    row: Prisma.salary_templatesGetPayload<{ include: typeof TEMPLATE_INCLUDE }>,
    names: Map<string, string>,
    salaryTypes: Map<number, string>,
    used: number,
  ) {
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      description: row.description,
      isActive: row.is_active,
      partnerId: row.partner_id,
      partnerName: row.partner_id ? (names.get(row.partner_id) ?? null) : null,
      salaryTypeId: Number(row.salary_type_id),
      salaryTypeName: salaryTypes.get(Number(row.salary_type_id)) ?? "",
      baseAmount: Number(row.base_amount),
      allowances: row.salary_template_allowances.map((item) => ({
        typeId: Number(item.allowance_type_id),
        amount: num(item.amount),
      })),
      deductions: row.salary_template_deductions.map((item) => ({
        typeId: Number(item.deduction_type_id),
        amount: num(item.amount),
      })),
      used,
    };
  }

  async templates(query: z.infer<typeof catalogQuery>) {
    const rows = await this.prisma.salary_templates.findMany({
      where: query.partnerId ? { OR: [{ partner_id: query.partnerId }, { partner_id: null }] } : {},
      include: TEMPLATE_INCLUDE,
      orderBy: { name: "asc" },
    });
    const [names, types, used] = await Promise.all([
      this.partnerNames(rows),
      this.prisma.salary_types.findMany({ select: { id: true, name: true } }),
      this.prisma.employees.groupBy({
        by: ["salary_template_id"],
        _count: { _all: true },
        where: { salary_template_id: { in: rows.map((row) => row.id) } },
      }),
    ]);
    const typeNames = new Map(types.map((type) => [Number(type.id), type.name]));
    const usedBy = new Map(used.map((row) => [Number(row.salary_template_id), row._count._all]));
    return {
      items: rows.map((row) =>
        this.templateDto(row, names, typeNames, usedBy.get(Number(row.id)) ?? 0),
      ),
    };
  }

  private async assertTemplate(body: z.infer<typeof templateBody>) {
    await this.assertPartner(body.partnerId);
    const type = await this.prisma.salary_types.findFirst({
      where: { id: BigInt(body.salaryTypeId) },
    });
    if (!type) throw apiError(422, "salary_type_not_found", "Không tìm thấy loại lương đã chọn.");
    const [allowances, deductions] = await Promise.all([
      this.prisma.allowance_types.count({
        where: { id: { in: body.allowances.map((item) => BigInt(item.typeId)) } },
      }),
      this.prisma.deduction_types.count({
        where: { id: { in: body.deductions.map((item) => BigInt(item.typeId)) } },
      }),
    ]);
    if (
      allowances !== new Set(body.allowances.map((item) => item.typeId)).size ||
      deductions !== new Set(body.deductions.map((item) => item.typeId)).size
    ) {
      throw apiError(422, "type_not_found", "Có loại phụ cấp hoặc khấu trừ không còn tồn tại.");
    }
  }

  private async writeTemplate(id: number | null, body: z.infer<typeof templateBody>) {
    await this.assertTemplate(body);
    const now = new Date();
    const lines = (items: z.infer<typeof templateBody>["allowances"], key: string) => {
      const seen = new Map(items.map((item) => [item.typeId, item.amount]));
      return [...seen].map(([typeId, value]) => ({
        [key]: BigInt(typeId),
        amount: value,
        created_at: now,
        updated_at: now,
      }));
    };
    const id2 = await this.prisma.$transaction(async (tx) => {
      const data = {
        partner_id: body.partnerId,
        name: body.name,
        salary_type_id: BigInt(body.salaryTypeId),
        base_amount: body.baseAmount,
        description: body.description,
        is_active: body.isActive,
        updated_at: now,
      };
      let templateId: bigint;
      if (id === null) {
        const slug = await this.uniqueTemplateSlug(body.name, body.partnerId);
        templateId = (
          await tx.salary_templates.create({ data: { ...data, slug, created_at: now } })
        ).id;
      } else {
        const found = await tx.salary_templates.findUnique({ where: { id: BigInt(id) } });
        if (!found) throw apiError(404, "not_found", "Không tìm thấy mẫu lương.");
        templateId = found.id;
        await tx.salary_templates.update({ where: { id: templateId }, data });
        await tx.salary_template_allowances.deleteMany({
          where: { salary_template_id: templateId },
        });
        await tx.salary_template_deductions.deleteMany({
          where: { salary_template_id: templateId },
        });
      }
      await tx.salary_template_allowances.createMany({
        data: lines(body.allowances, "allowance_type_id").map((row) => ({
          ...row,
          salary_template_id: templateId,
        })) as Prisma.salary_template_allowancesCreateManyInput[],
      });
      await tx.salary_template_deductions.createMany({
        data: lines(body.deductions, "deduction_type_id").map((row) => ({
          ...row,
          salary_template_id: templateId,
        })) as Prisma.salary_template_deductionsCreateManyInput[],
      });
      return templateId;
    });
    const rows = await this.templates({});
    return rows.items.find((item) => item.id === Number(id2));
  }

  private async uniqueTemplateSlug(base: string, partner: string | null) {
    const root = slugify(base) || "mau-luong";
    for (let i = 0; i < 50; i++) {
      const slug = i === 0 ? root : `${root}-${i + 1}`;
      const clash = await this.prisma.salary_templates.count({
        where: { slug, partner_id: partner },
      });
      if (!clash) return slug;
    }
    throw apiError(422, "slug_taken", "Không tạo được mã định danh, hãy đổi tên.");
  }

  createTemplate(body: z.infer<typeof templateBody>) {
    return this.writeTemplate(null, body);
  }

  updateTemplate(id: number, body: z.infer<typeof templateBody>) {
    return this.writeTemplate(id, body);
  }

  async removeTemplate(id: number) {
    const used = await this.prisma.employees.count({ where: { salary_template_id: BigInt(id) } });
    if (used > 0) {
      throw apiError(409, "in_use", "Mẫu lương đang được nhân viên sử dụng. Hãy tắt thay vì xoá.");
    }
    await this.prisma.$transaction([
      this.prisma.salary_template_allowances.deleteMany({
        where: { salary_template_id: BigInt(id) },
      }),
      this.prisma.salary_template_deductions.deleteMany({
        where: { salary_template_id: BigInt(id) },
      }),
    ]);
    const done = await this.prisma.salary_templates.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "not_found", "Không tìm thấy mẫu lương.");
    return { id };
  }
}
