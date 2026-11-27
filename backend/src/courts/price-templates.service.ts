import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { MAX_PRICE_COLUMNS, priceTableSchema, type PriceTableInput } from "./court-pricing.js";
import { CourtsService } from "./courts.service.js";

export const templateBody = z.object({
  name: z.string().trim().min(1, "Nhập tên mẫu giá.").max(255, "Tối đa 255 ký tự."),
  note: z.string().trim().max(2000, "Ghi chú tối đa 2000 ký tự.").nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  /** Chỉ định đối tác sở hữu; null hoặc bỏ trống = mẫu hệ thống dùng chung */
  partnerId: z.string().uuid("Mã đối tác không hợp lệ.").nullable().optional(),
  table: priceTableSchema,
});
export type TemplateInput = z.infer<typeof templateBody>;

export const templateQuery = z.object({
  scope: z.enum(["all", "system", "partner"]).default("all"),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  search: z.string().trim().max(100).optional(),
});
export type TemplateQuery = z.infer<typeof templateQuery>;

/** `replace` thay hẳn bảng giá của sân; `merge` chỉ thêm hoặc cập nhật các khung giờ có trong mẫu, giữ khung khác */
export const templateApplyBody = z.object({
  courtIds: z.array(z.number().int().positive()).min(1, "Chọn ít nhất một sân.").max(50),
  mode: z.enum(["replace", "merge"]).default("replace"),
});
export type TemplateApply = z.infer<typeof templateApplyBody>;

type Row = PriceTableInput["rows"][number];

type UnitsInput = {
  id: number;
  name: string;
  priceMode: "shared" | "own";
  priceTable: PriceTableInput | null;
}[];

const overlapsTime = (a: Row, b: Row) => a.startMinute < b.endMinute && b.startMinute < a.endMinute;

/**
 * Gộp mẫu vào bảng giá hiện có: cột khớp theo tên (cột đầu luôn khớp cột đầu), cột mới của mẫu được thêm vào. Với mỗi khung
 * giờ của mẫu, các thứ trùng giờ ở khung cũ bị gỡ (mẫu thắng), khung cũ hết thứ thì bỏ; rồi thêm khung của mẫu.
 */
export function mergeTables(
  existing: PriceTableInput | null,
  template: PriceTableInput,
): PriceTableInput {
  if (!existing) return template;
  const columns = [...existing.columns];
  const map = template.columns.map((name, index) => {
    if (index === 0) return 0;
    const at = columns.findIndex((item) => item.toLowerCase() === name.toLowerCase());
    if (at >= 0) return at;
    columns.push(name);
    return columns.length - 1;
  });
  if (columns.length > MAX_PRICE_COLUMNS) {
    throw apiError(400, "too_many_columns", `Gộp mẫu làm bảng giá vượt ${MAX_PRICE_COLUMNS} cột.`);
  }
  let rows: Row[] = existing.rows.map((row) => ({
    ...row,
    prices: [...row.prices, ...Array<null>(columns.length - row.prices.length).fill(null)],
  }));
  for (const item of template.rows) {
    const prices: (number | null)[] = Array<null>(columns.length).fill(null);
    item.prices.forEach((price, index) => {
      prices[map[index]] = price;
    });
    rows = rows
      .map((row) =>
        overlapsTime(row, item)
          ? { ...row, weekdays: row.weekdays.filter((day) => !item.weekdays.includes(day)) }
          : row,
      )
      .filter((row) => row.weekdays.length > 0);
    rows.push({ ...item, prices });
  }
  return { columns, rows };
}

/** Kiểm tra lại bảng giá sau khi gộp; báo lỗi đầu tiên bằng tiếng Việt */
function validated(table: PriceTableInput, courtName: string): PriceTableInput {
  const parsed = priceTableSchema.safeParse(table);
  if (!parsed.success) {
    throw apiError(
      400,
      "template_apply_invalid",
      `${courtName}: ${parsed.error.issues[0]?.message ?? "Bảng giá sau khi áp mẫu không hợp lệ."}`,
    );
  }
  return parsed.data;
}

/**
 * Mẫu giá (Price Template của 365sport): bộ cột giá và khung giờ dựng sẵn. Mẫu hệ thống dùng chung, mẫu của đối tác thì
 * riêng. Áp mẫu chép giá xuống bảng giá của sân (thay thế hoặc gộp); sửa mẫu về sau không đổi sân đã áp.
 */
@Injectable()
export class PriceTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courts: CourtsService,
  ) {}

  private toDto(
    row: Prisma.court_price_templatesGetPayload<object>,
    partners: Map<string, string>,
  ) {
    const table = { columns: row.columns, rows: row.rows } as unknown as PriceTableInput;
    return {
      id: Number(row.id),
      name: row.name,
      note: row.note,
      isActive: row.is_active,
      sortOrder: row.sort_order,
      isSystem: row.partner_id === null,
      partner: row.partner_id
        ? { id: row.partner_id, name: partners.get(row.partner_id) ?? "" }
        : null,
      sourceTemplateId: row.source_template_id === null ? null : Number(row.source_template_id),
      table,
      updatedAt: (row.updated_at ?? row.created_at)?.toISOString() ?? null,
    };
  }

  private async dtos(rows: Prisma.court_price_templatesGetPayload<object>[]) {
    const ids = [...new Set(rows.flatMap((row) => (row.partner_id ? [row.partner_id] : [])))];
    const partners = ids.length
      ? await this.prisma.partners.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(partners.map((partner) => [partner.id, partner.name]));
    return rows.map((row) => this.toDto(row, names));
  }

  async list(query: TemplateQuery) {
    const rows = await this.prisma.court_price_templates.findMany({
      where: {
        ...(query.scope === "system" && { partner_id: null }),
        ...(query.scope === "partner" && { partner_id: { not: null } }),
        ...(query.status === "active" && { is_active: true }),
        ...(query.status === "inactive" && { is_active: false }),
        ...(query.search && { name: { contains: query.search, mode: "insensitive" as const } }),
      },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    // Mẫu hệ thống đứng trước mẫu của đối tác
    rows.sort((a, b) => Number(a.partner_id !== null) - Number(b.partner_id !== null));
    return this.dtos(rows);
  }

  private async row(id: number) {
    const row = await this.prisma.court_price_templates.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "price_template_not_found", "Không tìm thấy mẫu giá.");
    return row;
  }

  async get(id: number) {
    return (await this.dtos([await this.row(id)]))[0];
  }

  private async assertPartner(partnerId: string | null | undefined) {
    if (!partnerId) return;
    const found = await this.prisma.partners.findUnique({
      where: { id: partnerId },
      select: { id: true },
    });
    if (!found) throw apiError(400, "partner_not_found", "Không tìm thấy đối tác.");
  }

  async create(user: AuthUser, input: TemplateInput) {
    await this.assertPartner(input.partnerId);
    const now = new Date();
    const created = await this.prisma.court_price_templates.create({
      data: {
        partner_id: input.partnerId ?? null,
        name: input.name,
        note: input.note || null,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        columns: input.table.columns,
        rows: input.table.rows,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return this.get(Number(created.id));
  }

  async update(id: number, input: TemplateInput) {
    await this.row(id);
    await this.assertPartner(input.partnerId);
    await this.prisma.court_price_templates.update({
      where: { id: BigInt(id) },
      data: {
        partner_id: input.partnerId ?? null,
        name: input.name,
        note: input.note || null,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        columns: input.table.columns,
        rows: input.table.rows,
        updated_at: new Date(),
      },
    });
    return this.get(id);
  }

  async remove(id: number) {
    await this.row(id);
    await this.prisma.court_price_templates.delete({ where: { id: BigInt(id) } });
    return { id };
  }

  /** Nhân bản thành mẫu mới (thêm "(copy)", mặc định tắt), nhớ mẫu gốc */
  async duplicate(user: AuthUser, id: number) {
    const row = await this.row(id);
    const now = new Date();
    const created = await this.prisma.court_price_templates.create({
      data: {
        partner_id: row.partner_id,
        source_template_id: row.id,
        name: `${row.name} (copy)`.slice(0, 255),
        note: row.note,
        is_active: false,
        sort_order: row.sort_order,
        columns: row.columns as Prisma.InputJsonValue,
        rows: row.rows as Prisma.InputJsonValue,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return this.get(Number(created.id));
  }

  /**
   * Áp mẫu vào bảng giá của các sân: bảng giá chung, và bảng giá riêng của từng sân chơi đặt chế độ riêng. Có sân không áp
   * được (vd gộp ra khung giờ chồng nhau) thì không sân nào bị đổi: mọi sân được kiểm tra trước khi ghi.
   */
  async apply(user: AuthUser, id: number, body: TemplateApply) {
    const template = await this.get(id);
    if (!template.isActive) {
      throw apiError(409, "price_template_inactive", "Mẫu giá đang tắt, bật lên rồi áp.");
    }
    const plans: { id: number; name: string; units: UnitsInput; common: PriceTableInput | null }[] =
      [];
    for (const courtId of new Set(body.courtIds)) {
      const court = await this.courts.get(courtId);
      const pick = (current: PriceTableInput | null) =>
        validated(
          body.mode === "replace" ? template.table : mergeTables(current, template.table),
          court.name,
        );
      const hasShared = court.units.some((unit) => unit.priceMode === "shared");
      plans.push({
        id: courtId,
        name: court.name,
        units: court.units.map((unit) => ({
          id: unit.id,
          name: unit.name,
          priceMode: unit.priceMode,
          priceTable: unit.priceMode === "own" ? pick(unit.priceTable) : null,
        })),
        common: hasShared || court.priceTable ? pick(court.priceTable) : null,
      });
    }
    const label = body.mode === "replace" ? "thay thế" : "gộp";
    for (const plan of plans) {
      await this.courts.update(
        plan.id,
        { units: plan.units, priceTable: plan.common },
        { userId: user.id, source: "template", note: `Áp mẫu "${template.name}" (${label}).` },
      );
    }
    return { applied: plans.map((plan) => ({ id: plan.id, name: plan.name })) };
  }
}
