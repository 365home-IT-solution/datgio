import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { unitSlotsSchema, type UnitSlotInput } from "./court-slots.js";
import { CourtsService } from "./courts.service.js";

export const templateBody = z.object({
  name: z.string().trim().min(1, "Nhập tên mẫu giá.").max(255, "Tối đa 255 ký tự."),
  note: z.string().trim().max(2000, "Ghi chú tối đa 2000 ký tự.").nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  /** Chỉ định đối tác sở hữu; null hoặc bỏ trống = mẫu hệ thống dùng chung */
  partnerId: z.string().uuid("Mã đối tác không hợp lệ.").nullable().optional(),
  /** Các khung giờ và giá của mẫu (như `price_template_slots` của 365sport) */
  slots: unitSlotsSchema.min(1, "Mẫu giá cần ít nhất một khung giờ."),
});
export type TemplateInput = z.infer<typeof templateBody>;

export const templateQuery = z.object({
  scope: z.enum(["all", "system", "partner"]).default("all"),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  search: z.string().trim().max(100).optional(),
});
export type TemplateQuery = z.infer<typeof templateQuery>;

/** `replace` thay hẳn khung giờ của sân chơi; `merge` chỉ thêm hoặc cập nhật các khung có trong mẫu, giữ khung khác */
export const templateApplyBody = z.object({
  courtIds: z.array(z.number().int().positive()).min(1, "Chọn ít nhất một sân.").max(50),
  mode: z.enum(["replace", "merge"]).default("replace"),
});
export type TemplateApply = z.infer<typeof templateApplyBody>;

/** Khung giờ của mẫu lưu dạng JSON → danh sách đã bỏ trường thừa */
const readSlots = (value: unknown): UnitSlotInput[] => {
  const parsed = unitSlotsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
};

const keyOf = (slot: { startMinute: number; endMinute: number }) =>
  `${slot.startMinute}-${slot.endMinute}`;

/**
 * Gộp mẫu vào khung giờ hiện có (như `applyToRoom` replace=false của 365sport): khung trùng giờ được cập nhật giá theo mẫu
 * (giữ các ngày đã chặn), khung chưa có được thêm, khung khác giữ nguyên.
 */
export function mergeSlots(existing: UnitSlotInput[], template: UnitSlotInput[]): UnitSlotInput[] {
  const byKey = new Map(existing.map((slot) => [keyOf(slot), slot]));
  for (const slot of template) {
    const have = byKey.get(keyOf(slot));
    byKey.set(
      keyOf(slot),
      have ? { ...have, price: slot.price, label: slot.label ?? have.label } : { ...slot },
    );
  }
  return [...byKey.values()];
}

/**
 * Mẫu giá (Price Template của 365sport): bộ khung giờ và giá dựng sẵn. Mẫu hệ thống dùng chung, mẫu của đối tác thì riêng.
 * Áp mẫu chép khung giờ và giá xuống các sân chơi của sân (thay thế hoặc gộp); sửa mẫu về sau không đổi sân đã áp.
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
      slots: readSlots(row.slots),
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
        slots: input.slots,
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
        slots: input.slots,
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
        slots: row.slots as Prisma.InputJsonValue,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return this.get(Number(created.id));
  }

  /**
   * Áp mẫu vào các sân chơi của các sân đã chọn (thay thế hoặc gộp). Có sân không áp được thì không sân nào bị đổi: mọi
   * sân được đọc và kiểm tra trước khi ghi.
   */
  async apply(user: AuthUser, id: number, body: TemplateApply) {
    const template = await this.get(id);
    if (!template.isActive) {
      throw apiError(409, "price_template_inactive", "Mẫu giá đang tắt, bật lên rồi áp.");
    }
    const plans: {
      id: number;
      name: string;
      units: { id: number; name: string; slots: UnitSlotInput[] }[];
    }[] = [];
    for (const courtId of new Set(body.courtIds)) {
      const court = await this.courts.get(courtId);
      plans.push({
        id: courtId,
        name: court.name,
        units: court.units.map((unit) => {
          const own: UnitSlotInput[] = unit.slots.map((slot) => ({
            startMinute: slot.startMinute,
            endMinute: slot.endMinute,
            label: slot.label,
            price: slot.price,
            blockedDates: slot.blockedDates,
          }));
          return {
            id: unit.id,
            name: unit.name,
            slots:
              body.mode === "replace"
                ? template.slots.map((slot) => {
                    const have = own.find((item) => keyOf(item) === keyOf(slot));
                    return { ...slot, blockedDates: have?.blockedDates };
                  })
                : mergeSlots(own, template.slots),
          };
        }),
      });
    }
    const label = body.mode === "replace" ? "thay thế" : "gộp";
    for (const plan of plans) {
      await this.courts.update(
        plan.id,
        { units: plan.units },
        { userId: user.id, source: "template", note: `Áp mẫu "${template.name}" (${label}).` },
      );
    }
    return { applied: plans.map((plan) => ({ id: plan.id, name: plan.name })) };
  }
}
