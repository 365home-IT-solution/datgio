import { allowedCourtIds, courtScope } from "../access/court-scope.js";
import { Injectable } from "@nestjs/common";
import { readTiers, type Tier } from "../bookings/booking-cancellation.js";
import { type BulkRule, bulkRulesSchema } from "../bookings/booking-discounts.js";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { folderUnder } from "../media/media.constants.js";
import { type MediaImageDto, MediaService } from "../media/media.service.js";
import { PartnerSubscriptionsService } from "../partners/partner-subscriptions.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, slugify } from "../common/values.js";
import {
  assertUnits,
  toUnitSlots,
  UNIT_SLOTS_INCLUDE,
  writeUnitSlots,
  type UnitSlot,
} from "./court-slots.js";
import type { CourtFilter, CourtInput } from "./courts.schemas.js";
import { PriceLogsService } from "./price-logs.service.js";

/** media_attachments của ảnh sân; ảnh đầu là ảnh bìa (lưu thêm ở `courts.thumbnail_id`) */
const COURT_PHOTOS = { attachable_type: "court", collection: "gallery" } as const;

/** Thư mục ảnh công khai được gắn cho sân: thư mục sân, hoặc "Khác" (ảnh dùng chung đã có trong thư viện) */
const PHOTO_FOLDERS = ["courts", "other"];

const SUMMARY_INCLUDE = {
  sport_categories: { select: { id: true, name: true } },
  partners: { select: { id: true, name: true } },
  media_files: true,
  _count: { select: { court_amenity_assigns: true, court_units: true } },
} satisfies Prisma.courtsInclude;

type SummaryRow = Prisma.courtsGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

/** Dòng trong danh sách sân */
export type CourtSummaryDto = {
  id: number;
  name: string;
  slug: string;
  category: { id: number; name: string };
  /** Đối tác sở hữu sân; null = chưa gán */
  partner: { id: string; name: string } | null;
  provinceName: string | null;
  wardName: string | null;
  address: string | null;
  unitCount: number;
  /** Giá thấp nhất ở cột "Cố định" trong các bảng giá của sân; null khi chưa có giá */
  priceFrom: number | null;
  isActive: boolean;
  isFeatured: boolean;
  amenityCount: number;
  coverUrl: string | null;
  updatedAt: string | null;
};

export type CourtDto = CourtSummaryDto & {
  shortDescription: string | null;
  description: string | null;
  provinceCode: number | null;
  wardCode: number | null;
  wifi: string | null;
  hotline: string | null;
  mapUrl: string | null;
  videoUrl: string | null;
  videoRatio: string | null;
  videoTitle: string | null;
  latitude: number | null;
  longitude: number | null;
  sortOrder: number;
  /** Mốc hoàn tiền khi khách huỷ; null = mặc định 70% */
  cancellationTiers: Tier[] | null;
  units: {
    id: number;
    name: string;
    slots: UnitSlot[];
    fullBookingDiscount: string | null;
    bulkDiscountRules: BulkRule[];
  }[];
  amenityIds: number[];
  services: { serviceId: number; priceOverride: number | null }[];
  photos: MediaImageDto[];
};

/** Quy tắc giảm theo số khung giờ lưu dạng JSON → danh sách hợp lệ (rỗng nếu chưa có hoặc hỏng) */
const readBulkRules = (value: unknown): BulkRule[] => {
  const parsed = bulkRulesSchema.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
};

/** Dữ liệu cột của `courts` từ input (chỉ trường có trong input; `null` là xoá giá trị) */
const toData = (input: Partial<CourtInput>) => ({
  name: input.name,
  sport_category_id:
    input.sportCategoryId === undefined ? undefined : BigInt(input.sportCategoryId),
  partner_id: input.partnerId,
  cancellation_tiers:
    input.cancellationTiers === undefined
      ? undefined
      : input.cancellationTiers === null
        ? Prisma.DbNull
        : input.cancellationTiers,
  short_description: input.shortDescription,
  description: input.description,
  province_code: input.provinceCode,
  province_name: input.provinceName,
  ward_code: input.wardCode,
  ward_name: input.wardName,
  address: input.address,
  wifi: input.wifi,
  hotline: input.hotline,
  map_url: input.mapUrl,
  video_url: input.videoUrl,
  video_ratio: input.videoRatio,
  video_title: input.videoTitle,
  latitude: input.latitude,
  longitude: input.longitude,
  is_active: input.isActive,
  is_featured: input.isFeatured,
  sort_order: input.sortOrder,
});

type Location = {
  provinceCode: number | null;
  provinceName: string | null;
  wardCode: number | null;
  wardName: string | null;
};

function assertLocation({ provinceCode, provinceName, wardCode, wardName }: Location) {
  if ((provinceCode === null) !== (provinceName === null)) {
    throw apiError(400, "location_invalid", "Tỉnh/Thành phố cần có cả mã và tên.");
  }
  if ((wardCode === null) !== (wardName === null)) {
    throw apiError(400, "location_invalid", "Phường/Xã cần có cả mã và tên.");
  }
  if (wardCode !== null && provinceCode === null) {
    throw apiError(400, "location_invalid", "Chọn Tỉnh/Thành phố trước khi chọn Phường/Xã.");
  }
}

/**
 * Sân thể thao (`courts`, chưa xoá) kèm tiện ích (`court_amenity_assigns`), dịch vụ
 * (`court_service_assigns`) và ảnh (`media_attachments` loại `court`, bộ `gallery`; ảnh đầu là ảnh bìa)
 */
@Injectable()
export class CourtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly priceLogs: PriceLogsService,
    private readonly plans: PartnerSubscriptionsService,
  ) {}

  private toSummary(row: SummaryRow, priceFrom: number | null): CourtSummaryDto {
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      category: { id: Number(row.sport_categories.id), name: row.sport_categories.name },
      partner: row.partners ? { id: row.partners.id, name: row.partners.name } : null,
      provinceName: row.province_name,
      wardName: row.ward_name,
      address: row.address,
      unitCount: row._count.court_units,
      priceFrom,
      isActive: row.is_active,
      isFeatured: row.is_featured,
      amenityCount: row._count.court_amenity_assigns,
      coverUrl: row.media_files ? this.media.toDto(row.media_files).urls.thumb : null,
      updatedAt: row.updated_at?.toISOString() ?? null,
    };
  }

  /**
   * Đối tác cho ô chọn "Đối tác" khi đặt sân và khi gán sân: đối tác đã được xác nhận, cộng thêm đối tác
   * đang sở hữu sân (kể cả chưa xác nhận) để không mất tên khi mở sân cũ.
   */
  async partners() {
    const ids = allowedCourtIds();
    const rows = await this.prisma.partners.findMany({
      where: {
        deleted_at: null,
        // Tài khoản bị giới hạn cơ sở (đối tác, nhân viên) chỉ thấy đối tác sở hữu các sân của mình
        ...(ids
          ? { courts: { some: { id: { in: ids }, deleted_at: null } } }
          : {
              OR: [{ verification_status: "approved" }, { courts: { some: { deleted_at: null } } }],
            }),
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({ id: row.id, name: row.name }));
  }

  async list(filter: CourtFilter) {
    const where: Prisma.courtsWhereInput = {
      deleted_at: null,
      AND: [courtScope()],
      ...(filter.categoryId && { sport_category_id: BigInt(filter.categoryId) }),
      ...(filter.partnerId && {
        partner_id: filter.partnerId === "none" ? null : filter.partnerId,
      }),
      ...(filter.status && { is_active: filter.status === "active" }),
      ...(filter.q && {
        OR: [
          { name: { contains: filter.q, mode: "insensitive" } },
          { slug: { contains: slugify(filter.q) } },
        ],
      }),
    };
    const [rows, total, active] = await Promise.all([
      this.prisma.courts.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.courts.count({ where }),
      this.prisma.courts.count({ where: { ...where, is_active: true } }),
    ]);
    const prices = await this.priceFrom(rows.map((row) => row.id));
    return {
      items: rows.map((row) => this.toSummary(row, prices.get(row.id) ?? null)),
      total,
      active,
      page: filter.page,
      limit: filter.limit,
    };
  }

  /** Giá thấp nhất của các khung giờ của các sân chơi đang bật, theo từng sân */
  private async priceFrom(courtIds: bigint[]): Promise<Map<bigint, number>> {
    const rows = await this.prisma.court_unit_slots.findMany({
      where: { court_units: { court_id: { in: courtIds }, is_active: true } },
      select: { price: true, court_units: { select: { court_id: true } } },
    });
    const lowest = new Map<bigint, number>();
    for (const row of rows) {
      const id = row.court_units.court_id;
      const price = Number(row.price);
      lowest.set(id, Math.min(lowest.get(id) ?? price, price));
    }
    return lowest;
  }

  /** Khung giờ dùng chung (khung hệ thống và khung của đối tác), xếp theo giờ bắt đầu */
  async timeSlots() {
    const rows = await this.prisma.court_time_slots.findMany({
      orderBy: [{ start_minute: "asc" }, { end_minute: "asc" }, { id: "asc" }],
      take: 1000,
    });
    return rows.map((row) => ({
      id: Number(row.id),
      partnerId: row.partner_id,
      startMinute: row.start_minute,
      endMinute: row.end_minute,
      label: row.label,
    }));
  }

  /**
   * Sân đang có khuyến mãi giảm giá hiệu lực lúc này (như `has_promotion` của `SearchController` 365sport: chỉ loại giảm theo
   * phần trăm hoặc số tiền, đang bật và trong thời hạn) để khách thấy và để xếp lên đầu.
   */
  private async promotedCourtIds(courtIds: bigint[]): Promise<Set<bigint>> {
    if (courtIds.length === 0) return new Set();
    const now = new Date();
    const links = await this.prisma.court_promotion_slots.findMany({
      where: {
        court_units: { court_id: { in: courtIds }, is_active: true },
        court_promotions: {
          is_active: true,
          type: { in: ["percentage", "fixed"] },
          start_at: { lte: now },
          end_at: { gte: now },
        },
      },
      select: { court_units: { select: { court_id: true } } },
    });
    return new Set(links.map((link) => link.court_units.court_id));
  }

  /** Sân đang hiển thị cho trang khách: tên, địa chỉ, số sân chơi, giá từ, ảnh bìa */
  async publicList(where: Prisma.courtsWhereInput = {}, take = 200) {
    const rows = await this.prisma.courts.findMany({
      where: { ...where, deleted_at: null, is_active: true },
      include: SUMMARY_INCLUDE,
      orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      take,
    });
    const prices = await this.priceFrom(rows.map((row) => row.id));
    const promoted = await this.promotedCourtIds(rows.map((row) => row.id));
    // Chỉ các trường dành cho khách: không lộ đối tác sở hữu, trạng thái hay số tiện ích
    return rows.map((row) => {
      const summary = this.toSummary(row, prices.get(row.id) ?? null);
      return {
        id: summary.id,
        name: summary.name,
        slug: summary.slug,
        category: summary.category,
        shortDescription: row.short_description,
        provinceName: summary.provinceName,
        wardName: summary.wardName,
        address: summary.address,
        unitCount: summary.unitCount,
        priceFrom: summary.priceFrom,
        hasPromotion: promoted.has(row.id),
        coverUrl: summary.coverUrl,
        latitude: row.latitude === null ? null : Number(row.latitude),
        longitude: row.longitude === null ? null : Number(row.longitude),
      };
    });
  }

  publicByCategory(categoryId: number) {
    return this.publicList({ sport_category_id: BigInt(categoryId) });
  }

  /** Ảnh của sân theo thứ tự (ảnh đầu là ảnh bìa) */
  private async photosOf(courtId: bigint): Promise<MediaImageDto[]> {
    const links = await this.prisma.media_attachments.findMany({
      where: {
        ...COURT_PHOTOS,
        attachable_id: String(courtId),
        media_files: { deleted_at: null },
      },
      include: { media_files: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    return links.map((link) => this.media.toDto(link.media_files));
  }

  async get(id: number): Promise<CourtDto> {
    const row = await this.prisma.courts.findFirst({
      where: { id: BigInt(id), deleted_at: null },
      include: {
        ...SUMMARY_INCLUDE,
        court_amenity_assigns: { select: { amenity_id: true }, orderBy: { amenity_id: "asc" } },
        court_service_assigns: {
          select: { service_id: true, price_override: true },
          orderBy: { service_id: "asc" },
        },
        court_units: {
          orderBy: [{ sort_order: "asc" }, { id: "asc" }],
          include: UNIT_SLOTS_INCLUDE,
        },
      },
    });
    if (!row) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    const prices = await this.priceFrom([row.id]);
    return {
      ...this.toSummary(row, prices.get(row.id) ?? null),
      shortDescription: row.short_description,
      description: row.description,
      provinceCode: row.province_code,
      wardCode: row.ward_code,
      wifi: row.wifi,
      hotline: row.hotline,
      mapUrl: row.map_url,
      videoUrl: row.video_url,
      videoRatio: row.video_ratio,
      videoTitle: row.video_title,
      latitude: num(row.latitude),
      longitude: num(row.longitude),
      sortOrder: row.sort_order,
      cancellationTiers: readTiers(row.cancellation_tiers),
      units: row.court_units.map((unit) => ({
        id: Number(unit.id),
        name: unit.name,
        slots: toUnitSlots(unit),
        fullBookingDiscount: unit.full_booking_discount,
        bulkDiscountRules: readBulkRules(unit.bulk_discount_rules),
      })),
      amenityIds: row.court_amenity_assigns.map((a) => Number(a.amenity_id)),
      services: row.court_service_assigns.map((s) => ({
        serviceId: Number(s.service_id),
        priceOverride: num(s.price_override),
      })),
      photos: await this.photosOf(row.id),
    };
  }

  /** Kiểm tra danh mục, vị trí, sân chơi, tiện ích, dịch vụ và ảnh trong input có tồn tại */
  private async checkRefs(input: Partial<CourtInput>) {
    if (input.sportCategoryId !== undefined) {
      const found = await this.prisma.sport_categories.findUnique({
        where: { id: BigInt(input.sportCategoryId) },
      });
      if (!found) throw apiError(400, "category_not_found", "Danh mục không tồn tại.");
    }
    if (input.partnerId) {
      const partner = await this.prisma.partners.findFirst({
        where: { id: input.partnerId, deleted_at: null },
        select: { id: true },
      });
      if (!partner) throw apiError(400, "partner_not_found", "Đối tác không tồn tại.");
    }
    if (input.amenityIds?.length) {
      const ids = [...new Set(input.amenityIds)];
      const found = await this.prisma.court_amenities.count({
        where: { id: { in: ids.map(BigInt) } },
      });
      if (found !== ids.length) {
        throw apiError(400, "amenity_not_found", "Có tiện ích không tồn tại.");
      }
    }
    if (input.services?.length) {
      const ids = input.services.map((s) => s.serviceId);
      if (new Set(ids).size !== ids.length) {
        throw apiError(400, "duplicate_service", "Có dịch vụ bị trùng.");
      }
      const found = await this.prisma.court_services.count({
        where: { id: { in: ids.map(BigInt) } },
      });
      if (found !== ids.length) {
        throw apiError(400, "service_not_found", "Có dịch vụ không tồn tại.");
      }
    }
    if (input.photos?.length) {
      const ids = input.photos.map((p) => p.id);
      if (new Set(ids).size !== ids.length) {
        throw apiError(400, "duplicate_photo", "Có ảnh bị trùng.");
      }
      // Chỉ nhận ảnh công khai trong thư viện, chưa xoá, xử lý không lỗi
      const found = await this.prisma.media_files.count({
        where: {
          id: { in: ids.map(BigInt) },
          disk: "public",
          ...folderUnder(PHOTO_FOLDERS),
          deleted_at: null,
          status: { not: "failed" },
        },
      });
      if (found !== ids.length) {
        throw apiError(
          400,
          "photo_not_found",
          "Có ảnh không tồn tại hoặc xử lý lỗi, vui lòng tải lại.",
        );
      }
    }
  }

  private async uniqueSlug(name: string) {
    const base = slugify(name) || "san";
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await this.prisma.courts.findUnique({ where: { slug } }))) return slug;
    }
  }

  /**
   * Ghi lại sân chơi và khung giờ. Sân chơi đã có (theo id) giữ nguyên id, sân chơi không còn trong danh sách bị xoá
   * (kéo theo khung giờ của nó); khung giờ của từng sân chơi được ghi lại theo input.
   */
  private async writeUnits(
    tx: Prisma.TransactionClient,
    courtId: bigint,
    units: CourtInput["units"],
    now: Date,
  ) {
    const court = await tx.courts.findUniqueOrThrow({
      where: { id: courtId },
      select: { partner_id: true },
    });
    const existing = await tx.court_units.findMany({
      where: { court_id: courtId },
      select: { id: true },
    });
    const owned = new Set(existing.map((unit) => unit.id));
    for (const unit of units) {
      if (unit.id && !owned.has(BigInt(unit.id))) {
        throw apiError(400, "unit_not_found", "Có sân chơi không thuộc sân thể thao này.");
      }
    }
    const keep = units.flatMap((unit) => (unit.id ? [BigInt(unit.id)] : []));
    await tx.court_units.deleteMany({ where: { court_id: courtId, id: { notIn: keep } } });
    for (const [index, unit] of units.entries()) {
      const data = {
        name: unit.name,
        sort_order: index,
        updated_at: now,
        // Không gửi thì giữ nguyên (áp mẫu giá không được xoá quy tắc giảm của sân chơi)
        full_booking_discount: unit.fullBookingDiscount,
        bulk_discount_rules:
          unit.bulkDiscountRules === undefined
            ? undefined
            : unit.bulkDiscountRules.length
              ? unit.bulkDiscountRules
              : Prisma.DbNull,
      };
      const saved = unit.id
        ? await tx.court_units.update({
            where: { id: BigInt(unit.id) },
            data,
            select: { id: true },
          })
        : await tx.court_units.create({
            data: { ...data, court_id: courtId, created_at: now },
            select: { id: true },
          });
      await writeUnitSlots(tx, saved.id, court.partner_id, unit.slots, now);
    }
  }

  /** Ghi lại toàn bộ sân chơi, bảng giá, tiện ích, dịch vụ và ảnh của sân (khi có trong input) */
  private async writeRelations(
    tx: Prisma.TransactionClient,
    courtId: bigint,
    input: Partial<CourtInput>,
    now: Date,
  ) {
    if (input.units) {
      await this.writeUnits(tx, courtId, input.units, now);
    }
    if (input.amenityIds) {
      await tx.court_amenity_assigns.deleteMany({ where: { court_id: courtId } });
      await tx.court_amenity_assigns.createMany({
        data: [...new Set(input.amenityIds)].map((id) => ({
          court_id: courtId,
          amenity_id: BigInt(id),
        })),
      });
    }
    if (input.services) {
      await tx.court_service_assigns.deleteMany({ where: { court_id: courtId } });
      await tx.court_service_assigns.createMany({
        data: input.services.map((s) => ({
          court_id: courtId,
          service_id: BigInt(s.serviceId),
          price_override: s.priceOverride,
        })),
      });
    }
    if (input.photos) {
      const attachable = { ...COURT_PHOTOS, attachable_id: String(courtId) };
      // Ảnh đang gắn trước khi lưu: ảnh bị gỡ cần tính lại is_used
      const previous = await tx.media_attachments.findMany({
        where: attachable,
        select: { media_file_id: true },
      });
      await tx.media_attachments.deleteMany({ where: attachable });
      await tx.media_attachments.createMany({
        data: input.photos.map((photo, i) => ({
          ...attachable,
          media_file_id: BigInt(photo.id),
          sort_order: BigInt(i),
          created_at: now,
          updated_at: now,
        })),
      });
      // Ảnh đầu là ảnh bìa: lưu ở courts.thumbnail_id để danh sách lấy nhanh
      await tx.courts.update({
        where: { id: courtId },
        data: { thumbnail_id: input.photos.length ? BigInt(input.photos[0].id) : null },
      });
      // Thông tin SEO của từng ảnh (alt, title, caption) lưu ở media_files
      for (const photo of input.photos) {
        await tx.media_files.update({
          where: { id: BigInt(photo.id) },
          data: {
            alt_text: photo.altText,
            title: photo.title,
            caption: photo.caption,
            updated_at: now,
          },
        });
      }
      await this.media.syncUsage(tx, [
        ...previous.map((link) => link.media_file_id),
        ...input.photos.map((photo) => BigInt(photo.id)),
      ]);
    }
  }

  async create(input: CourtInput): Promise<CourtDto> {
    // Gói dịch vụ của đối tác: có tính năng sân và còn chỗ chi nhánh
    await this.plans.assertFeature(input.partnerId ?? null, "courts");
    await this.plans.assertBranchRoom(input.partnerId ?? null);
    assertLocation({
      provinceCode: input.provinceCode ?? null,
      provinceName: input.provinceName ?? null,
      wardCode: input.wardCode ?? null,
      wardName: input.wardName ?? null,
    });
    assertUnits(input.units);
    await this.checkRefs(input);
    const now = new Date();
    const slug = await this.uniqueSlug(input.name);
    const id = await this.prisma.$transaction(async (tx) => {
      const created = await tx.courts.create({
        data: {
          ...toData(input),
          name: input.name,
          sport_category_id: BigInt(input.sportCategoryId),
          slug,
          created_at: now,
          updated_at: now,
        },
        select: { id: true },
      });
      await this.writeRelations(tx, created.id, input, now);
      return created.id;
    });
    return this.get(Number(id));
  }

  async update(
    id: number,
    input: Partial<CourtInput>,
    meta?: { userId?: string | null; source?: "manual" | "template"; note?: string },
  ): Promise<CourtDto> {
    const current = await this.prisma.courts.findFirst({
      where: { id: BigInt(id), deleted_at: null },
      select: { id: true },
    });
    if (!current) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    const patch = { ...input };
    const before = await this.prisma.courts.findUniqueOrThrow({ where: { id: current.id } });
    // Đổi tỉnh mà không gửi phường: phường cũ thuộc tỉnh khác nên bỏ
    if (
      patch.provinceCode !== undefined &&
      patch.provinceCode !== before.province_code &&
      patch.wardCode === undefined
    ) {
      patch.wardCode = null;
      patch.wardName = null;
    }
    assertLocation({
      provinceCode: patch.provinceCode !== undefined ? patch.provinceCode : before.province_code,
      provinceName: patch.provinceName !== undefined ? patch.provinceName : before.province_name,
      wardCode: patch.wardCode !== undefined ? patch.wardCode : before.ward_code,
      wardName: patch.wardName !== undefined ? patch.wardName : before.ward_name,
    });
    if (patch.units) assertUnits(patch.units);
    await this.checkRefs(patch);
    const priceBefore = patch.units ? await this.get(id) : null;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Không đổi slug khi đổi tên: slug nằm trong URL công khai của sân
      await tx.courts.update({
        where: { id: current.id },
        data: { ...toData(patch), updated_at: now },
      });
      await this.writeRelations(tx, current.id, patch, now);
    });
    const after = await this.get(id);
    if (priceBefore) await this.logPricing(priceBefore, after, meta);
    return after;
  }

  /** Ghi nhật ký đổi giá cho từng sân chơi nếu khung giờ hoặc giá có đổi */
  private async logPricing(
    before: CourtDto,
    after: CourtDto,
    meta?: { userId?: string | null; source?: "manual" | "template"; note?: string },
  ) {
    const old = new Map(before.units.map((unit) => [unit.id, unit]));
    for (const unit of after.units) {
      await this.priceLogs
        .record({
          courtId: after.id,
          unitId: unit.id,
          source: meta?.source ?? "manual",
          note: meta?.note,
          userId: meta?.userId ?? null,
          oldSlots: old.get(unit.id)?.slots ?? null,
          newSlots: unit.slots,
        })
        .catch(() => undefined);
    }
  }

  /** Xoá mềm: ẩn sân, gỡ ảnh khỏi sân để ảnh không còn tính là đang dùng */
  async remove(id: number): Promise<{ id: number }> {
    const current = await this.prisma.courts.findFirst({
      where: { id: BigInt(id), deleted_at: null },
      select: { id: true },
    });
    if (!current) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const attachable = { ...COURT_PHOTOS, attachable_id: String(current.id) };
      const photos = await tx.media_attachments.findMany({
        where: attachable,
        select: { media_file_id: true },
      });
      await tx.media_attachments.deleteMany({ where: attachable });
      await tx.courts.update({
        where: { id: current.id },
        data: { deleted_at: now, is_active: false, thumbnail_id: null, updated_at: now },
      });
      await this.media.syncUsage(
        tx,
        photos.map((link) => link.media_file_id),
      );
    });
    return { id };
  }
}
