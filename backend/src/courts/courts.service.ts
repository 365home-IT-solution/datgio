import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { folderUnder } from "../media/media.constants.js";
import { type MediaImageDto, MediaService } from "../media/media.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, slugify, textToTime, timeToText } from "../rooms/values.js";
import type { CourtFilter, CourtInput } from "./courts.schemas.js";

/** media_attachments của ảnh sân; ảnh đầu là ảnh bìa (lưu thêm ở `courts.thumbnail_id`) */
const COURT_PHOTOS = { attachable_type: "court", collection: "gallery" } as const;

/** Thư mục ảnh công khai được gắn cho sân: thư mục sân, hoặc "Khác" (ảnh dùng chung đã có trong thư viện) */
const PHOTO_FOLDERS = ["courts", "other"];

const SUMMARY_INCLUDE = {
  sport_categories: { select: { id: true, name: true } },
  branches: { select: { id: true, name: true } },
  media_files: true,
  _count: { select: { court_amenity_assigns: true } },
} satisfies Prisma.courtsInclude;

type SummaryRow = Prisma.courtsGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

/** Dòng trong danh sách sân */
export type CourtSummaryDto = {
  id: number;
  name: string;
  slug: string;
  category: { id: number; name: string };
  branch: { id: number; name: string } | null;
  capacity: number | null;
  isIndoor: boolean;
  pricePerHour: number;
  isActive: boolean;
  isFeatured: boolean;
  amenityCount: number;
  coverUrl: string | null;
  updatedAt: string | null;
};

export type CourtDto = CourtSummaryDto & {
  shortDescription: string | null;
  description: string | null;
  lengthM: number | null;
  widthM: number | null;
  surface: string | null;
  peakPricePerHour: number | null;
  weekendPricePerHour: number | null;
  openTime: string | null;
  closeTime: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  mapUrl: string | null;
  sortOrder: number;
  amenityIds: number[];
  services: { serviceId: number; priceOverride: number | null }[];
  photos: MediaImageDto[];
};

/** Dữ liệu cột của `courts` từ input (chỉ trường có trong input; `null` là xoá giá trị) */
const toData = (input: Partial<CourtInput>) => ({
  name: input.name,
  sport_category_id:
    input.sportCategoryId === undefined ? undefined : BigInt(input.sportCategoryId),
  branch_id: input.branchId === undefined ? undefined : input.branchId && BigInt(input.branchId),
  short_description: input.shortDescription,
  description: input.description,
  length_m: input.lengthM,
  width_m: input.widthM,
  surface: input.surface,
  is_indoor: input.isIndoor,
  capacity: input.capacity,
  price_per_hour: input.pricePerHour,
  peak_price_per_hour: input.peakPricePerHour,
  weekend_price_per_hour: input.weekendPricePerHour,
  open_time: textToTime(input.openTime),
  close_time: textToTime(input.closeTime),
  address: input.address,
  latitude: input.latitude,
  longitude: input.longitude,
  map_url: input.mapUrl,
  is_active: input.isActive,
  is_featured: input.isFeatured,
  sort_order: input.sortOrder,
});

/**
 * Sân thể thao (`courts`, chưa xoá) kèm tiện ích (`court_amenity_assigns`), dịch vụ
 * (`court_service_assigns`) và ảnh (`media_attachments` loại `court`, bộ `gallery`; ảnh đầu là ảnh bìa)
 */
@Injectable()
export class CourtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private toSummary(row: SummaryRow): CourtSummaryDto {
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      category: { id: Number(row.sport_categories.id), name: row.sport_categories.name },
      branch: row.branches ? { id: Number(row.branches.id), name: row.branches.name } : null,
      capacity: row.capacity,
      isIndoor: row.is_indoor,
      pricePerHour: num(row.price_per_hour) ?? 0,
      isActive: row.is_active,
      isFeatured: row.is_featured,
      amenityCount: row._count.court_amenity_assigns,
      coverUrl: row.media_files ? this.media.toDto(row.media_files).urls.thumb : null,
      updatedAt: row.updated_at?.toISOString() ?? null,
    };
  }

  async list(filter: CourtFilter) {
    const where: Prisma.courtsWhereInput = {
      deleted_at: null,
      ...(filter.categoryId && { sport_category_id: BigInt(filter.categoryId) }),
      ...(filter.branchId && { branch_id: BigInt(filter.branchId) }),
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
    return {
      items: rows.map((row) => this.toSummary(row)),
      total,
      active,
      page: filter.page,
      limit: filter.limit,
    };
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
      },
    });
    if (!row) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    return {
      ...this.toSummary(row),
      shortDescription: row.short_description,
      description: row.description,
      lengthM: num(row.length_m),
      widthM: num(row.width_m),
      surface: row.surface,
      peakPricePerHour: num(row.peak_price_per_hour),
      weekendPricePerHour: num(row.weekend_price_per_hour),
      openTime: timeToText(row.open_time),
      closeTime: timeToText(row.close_time),
      address: row.address,
      latitude: num(row.latitude),
      longitude: num(row.longitude),
      mapUrl: row.map_url,
      sortOrder: row.sort_order,
      amenityIds: row.court_amenity_assigns.map((a) => Number(a.amenity_id)),
      services: row.court_service_assigns.map((s) => ({
        serviceId: Number(s.service_id),
        priceOverride: num(s.price_override),
      })),
      photos: await this.photosOf(row.id),
    };
  }

  /** Kiểm tra danh mục, chi nhánh, tiện ích, dịch vụ và ảnh trong input có tồn tại */
  private async checkRefs(input: Partial<CourtInput>) {
    if (input.sportCategoryId !== undefined) {
      const found = await this.prisma.sport_categories.findUnique({
        where: { id: BigInt(input.sportCategoryId) },
      });
      if (!found) throw apiError(400, "category_not_found", "Danh mục không tồn tại.");
    }
    if (input.branchId) {
      const found = await this.prisma.branches.findFirst({
        where: { id: BigInt(input.branchId), deleted_at: null },
      });
      if (!found) throw apiError(400, "branch_not_found", "Chi nhánh không tồn tại.");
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

  /** Ghi lại toàn bộ tiện ích, dịch vụ và ảnh của sân (khi có trong input) */
  private async writeRelations(
    tx: Prisma.TransactionClient,
    courtId: bigint,
    input: Partial<CourtInput>,
    now: Date,
  ) {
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

  async update(id: number, input: Partial<CourtInput>): Promise<CourtDto> {
    const current = await this.prisma.courts.findFirst({
      where: { id: BigInt(id), deleted_at: null },
      select: { id: true },
    });
    if (!current) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    await this.checkRefs(input);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Không đổi slug khi đổi tên: slug nằm trong URL công khai của sân
      await tx.courts.update({
        where: { id: current.id },
        data: { ...toData(input), updated_at: now },
      });
      await this.writeRelations(tx, current.id, input, now);
    });
    return this.get(id);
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
