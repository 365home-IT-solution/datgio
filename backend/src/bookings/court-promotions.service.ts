import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { allowedCourtIds } from "../access/court-scope.js";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { MediaService } from "../media/media.service.js";
import { PartnerSubscriptionsService } from "../partners/partner-subscriptions.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const money = z.number().int().min(0).max(1_000_000_000);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ dạng HH:mm.");

export const promotionBody = z
  .object({
    name: z.string().trim().min(1, "Nhập tên khuyến mãi.").max(255),
    description: z.string().trim().max(2000).nullable().optional(),
    labelClient: z.string().trim().max(100).nullable().optional(),
    /** Ảnh trong thư viện; bỏ trống khi sửa = giữ nguyên, null = bỏ ảnh */
    imageId: z.number().int().positive().nullable().optional(),
    type: z.enum(["percentage", "fixed", "increase_percentage", "increase_fixed"]),
    value: money,
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    isActive: z.boolean().default(true),
    /** 0 = Chủ nhật … 6 = Thứ bảy; rỗng là mọi ngày */
    days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    excludedDates: z
      .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .max(366)
      .default([]),
    timeRanges: z
      .array(z.object({ start: hhmm, end: hhmm }))
      .max(10)
      .default([]),
    /** Sân và các sân chơi, khung giờ được áp; bỏ trống sân chơi hoặc khung giờ là tất cả */
    courtId: z.number().int().positive(),
    unitIds: z.array(z.number().int().positive()).max(100).default([]),
    timeSlotIds: z.array(z.number().int().positive()).max(200).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.type.endsWith("percentage") && value.value > 100) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Phần trăm tối đa 100." });
    }
    if (new Date(value.endAt) <= new Date(value.startAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "Ngày kết thúc phải sau ngày bắt đầu.",
      });
    }
  });
export type PromotionInput = z.infer<typeof promotionBody>;

export const promotionListQuery = z.object({
  status: z.enum(["all", "active", "inactive"]).default("all"),
});

/**
 * Khuyến mãi theo khung giờ (Promotion của 365sport): giảm hoặc tăng giá theo % hoặc tiền, trong khoảng ngày, theo thứ,
 * ngày loại trừ và giờ lặp, gắn vào các khung giờ của sân chơi. Mọi khuyến mãi áp được cho một khung đều được tính.
 */
@Injectable()
export class CourtPromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: PartnerSubscriptionsService,
    private readonly media: MediaService,
  ) {}

  /** Ảnh phải là ảnh công khai trong thư viện, đã xử lý xong và chưa xoá */
  private async assertImage(imageId: number | null | undefined) {
    if (!imageId) return;
    const found = await this.prisma.media_files.count({
      where: { id: BigInt(imageId), disk: "public", status: "completed", deleted_at: null },
    });
    if (!found) {
      throw apiError(
        400,
        "image_not_found",
        "Ảnh không tồn tại hoặc chưa xử lý xong, vui lòng chọn lại.",
      );
    }
  }

  private async dto(id: bigint) {
    const row = await this.prisma.court_promotions.findUniqueOrThrow({
      where: { id },
      include: { court_promotion_slots: { include: { court_units: true } } },
    });
    const links = row.court_promotion_slots;
    const unit = links[0]?.court_units;
    const court = unit
      ? await this.prisma.courts.findUnique({
          where: { id: unit.court_id },
          select: { id: true, name: true },
        })
      : null;
    const file = row.image_id
      ? await this.prisma.media_files.findFirst({ where: { id: row.image_id, deleted_at: null } })
      : null;
    return {
      id: Number(row.id),
      name: row.name,
      description: row.description,
      image: file ? { id: Number(file.id), url: this.media.toDto(file).urls.thumb } : null,
      labelClient: row.label_client,
      type: row.type,
      value: Number(row.value),
      startAt: row.start_at.toISOString(),
      endAt: row.end_at.toISOString(),
      isActive: row.is_active,
      days: Array.isArray(row.applicable_days_of_week) ? row.applicable_days_of_week : [],
      excludedDates: Array.isArray(row.excluded_dates) ? row.excluded_dates : [],
      timeRanges: Array.isArray(row.applicable_time_slots) ? row.applicable_time_slots : [],
      courtId: court ? Number(court.id) : null,
      courtName: court?.name ?? null,
      unitIds: [...new Set(links.map((link) => Number(link.unit_id)))],
      timeSlotIds: [...new Set(links.map((link) => Number(link.time_slot_id)))],
      slotCount: links.length,
    };
  }

  async list(query: z.infer<typeof promotionListQuery>) {
    const rows = await this.prisma.court_promotions.findMany({
      where: {
        ...(allowedCourtIds() && {
          court_promotion_slots: {
            some: { court_units: { court_id: { in: allowedCourtIds() ?? [] } } },
          },
        }),
        ...(query.status === "active" && { is_active: true }),
        ...(query.status === "inactive" && { is_active: false }),
      },
      orderBy: { id: "desc" },
      select: { id: true },
    });
    return { items: await Promise.all(rows.map((row) => this.dto(row.id))) };
  }

  /** Nhân viên bị giới hạn cơ sở chỉ quản lý được khuyến mãi của sân mình */
  private assertCourtInScope(courtId: number | null | undefined) {
    const ids = allowedCourtIds();
    if (ids && (!courtId || !ids.includes(BigInt(courtId)))) {
      throw apiError(
        403,
        "court_scope",
        "Bạn chỉ quản lý được khuyến mãi của cơ sở được phân quyền.",
      );
    }
  }

  async get(id: number) {
    const found = await this.prisma.court_promotions.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "promotion_not_found", "Không tìm thấy khuyến mãi.");
    const dto = await this.dto(found.id);
    this.assertCourtInScope(dto.courtId);
    return dto;
  }

  /** Các cặp (sân chơi, khung giờ) có thật trong phạm vi đã chọn */
  private async targets(input: PromotionInput) {
    const units = await this.prisma.court_units.findMany({
      where: {
        court_id: BigInt(input.courtId),
        ...(input.unitIds.length > 0 && { id: { in: input.unitIds.map(BigInt) } }),
      },
      include: { court_unit_slots: { select: { time_slot_id: true } } },
    });
    if (units.length === 0)
      throw apiError(400, "court_not_found", "Không tìm thấy sân hoặc sân chơi.");
    const wanted = new Set(input.timeSlotIds.map(BigInt));
    const pairs = units.flatMap((unit) =>
      unit.court_unit_slots
        .filter((slot) => wanted.size === 0 || wanted.has(slot.time_slot_id))
        .map((slot) => ({ unit_id: unit.id, time_slot_id: slot.time_slot_id })),
    );
    if (pairs.length === 0) {
      throw apiError(400, "no_slot", "Phạm vi đã chọn không có khung giờ nào của sân chơi.");
    }
    return pairs;
  }

  private data(input: PromotionInput) {
    return {
      name: input.name,
      description: input.description || null,
      label_client: input.labelClient || null,
      type: input.type,
      value: input.value,
      start_at: new Date(input.startAt),
      end_at: new Date(input.endAt),
      is_active: input.isActive,
      applicable_days_of_week: input.days,
      excluded_dates: input.excludedDates,
      applicable_time_slots: input.timeRanges,
    };
  }

  async create(user: AuthUser, input: PromotionInput) {
    this.assertCourtInScope(input.courtId);
    const pairs = await this.targets(input);
    const court = await this.prisma.courts.findUnique({
      where: { id: BigInt(input.courtId) },
      select: { partner_id: true },
    });
    await this.plans.assertFeature(court?.partner_id ?? null, "promotions");
    await this.assertImage(input.imageId);
    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.court_promotions.create({
        data: {
          ...this.data(input),
          image_id: input.imageId ? BigInt(input.imageId) : null,
          partner_id: court?.partner_id ?? null,
          created_by: user.id,
          created_at: now,
          updated_at: now,
          court_promotion_slots: { create: pairs },
        },
        select: { id: true, image_id: true },
      });
      if (row.image_id) await this.media.syncUsage(tx, [row.image_id]);
      return row;
    });
    return this.dto(created.id);
  }

  async update(id: number, input: PromotionInput) {
    await this.get(id);
    this.assertCourtInScope(input.courtId);
    const pairs = await this.targets(input);
    await this.assertImage(input.imageId);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.court_promotions.findUniqueOrThrow({
        where: { id: BigInt(id) },
        select: { image_id: true },
      });
      await tx.court_promotion_slots.deleteMany({ where: { promotion_id: BigInt(id) } });
      const after = await tx.court_promotions.update({
        where: { id: BigInt(id) },
        data: {
          ...this.data(input),
          // undefined = giữ ảnh hiện có; null = bỏ ảnh
          image_id:
            input.imageId === undefined ? undefined : input.imageId ? BigInt(input.imageId) : null,
          updated_at: new Date(),
          court_promotion_slots: { create: pairs },
        },
        select: { image_id: true },
      });
      const touched = [before.image_id, after.image_id].filter(
        (value): value is bigint => value !== null,
      );
      await this.media.syncUsage(tx, touched);
    });
    return this.dto(BigInt(id));
  }

  async remove(id: number) {
    await this.get(id);
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.court_promotions.delete({
        where: { id: BigInt(id) },
        select: { image_id: true },
      });
      if (row.image_id) await this.media.syncUsage(tx, [row.image_id]);
    });
    return { id };
  }
}
