import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type {
  court_amenities,
  court_services,
  media_files,
  sport_categories,
} from "../generated/prisma/client.js";
import { MediaService } from "../media/media.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, slugify } from "../common/values.js";
import type { AmenityInput, CategoryInput, ServiceInput } from "./courts.schemas.js";

export type CategoryDto = {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  description: string | null;
  /** Ảnh của danh mục (bản 400px), null nếu chưa chọn */
  image: { id: number; url: string | null } | null;
  isActive: boolean;
  isOutdoor: boolean;
  sortOrder: number;
  courtCount: number;
};

/** Danh mục hiện cho khách (chỉ danh mục đang bật) */
export type PublicCategoryDto = { id: number; name: string; slug: string; imageUrl: string | null };

/** Danh mục kèm mô tả, cho trang danh mục của khách */
export type PublicCategoryDetailDto = PublicCategoryDto & { description: string | null };

export type AmenityDto = {
  id: number;
  name: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  courtCount: number;
};

export type ServiceDto = {
  id: number;
  name: string;
  description: string | null;
  price: number;
  unit: string | null;
  isActive: boolean;
  sortOrder: number;
  courtCount: number;
  /** Vật tư cho thuê kèm dịch vụ (thuê dụng cụ); null là dịch vụ thường */
  warehouseItemId: number | null;
  warehouseItemName: string | null;
};

type CategoryRow = sport_categories & { media_files?: media_files | null };

const toCategory = (
  row: CategoryRow,
  thumbUrl: (file: media_files) => string | null,
  courtCount = 0,
): CategoryDto => ({
  id: Number(row.id),
  name: row.name,
  slug: row.slug,
  icon: row.icon,
  description: row.description,
  image: row.media_files
    ? { id: Number(row.media_files.id), url: thumbUrl(row.media_files) }
    : null,
  isActive: row.is_active,
  isOutdoor: row.is_outdoor,
  sortOrder: row.sort_order,
  courtCount,
});

const toAmenity = (row: court_amenities, courtCount = 0): AmenityDto => ({
  id: Number(row.id),
  name: row.name,
  icon: row.icon,
  isActive: row.is_active,
  sortOrder: row.sort_order,
  courtCount,
});

const toService = (
  row: court_services,
  courtCount = 0,
  itemName: string | null = null,
): ServiceDto => ({
  id: Number(row.id),
  name: row.name,
  description: row.description,
  price: num(row.price) ?? 0,
  unit: row.unit,
  isActive: row.is_active,
  sortOrder: row.sort_order,
  courtCount,
  warehouseItemId: row.warehouse_item_id === null ? null : Number(row.warehouse_item_id),
  warehouseItemName: itemName,
});

/** Danh mục dùng khi tạo sân: môn thể thao (`sport_categories`), tiện ích và dịch vụ đi kèm */
@Injectable()
export class CourtCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  /** URL ảnh bản nhỏ (400px) của một ảnh trong thư viện, null khi chưa xử lý xong */
  private thumbUrl = (file: media_files): string | null => this.media.toDto(file).urls.thumb;

  /* ---------- Danh mục môn thể thao ---------- */

  /** Ảnh danh mục phải là ảnh công khai trong thư viện, đã xử lý xong và chưa xoá */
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

  private readonly categoryInclude = { media_files: true } as const;

  async categories(): Promise<CategoryDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.sport_categories.findMany({
        include: this.categoryInclude,
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      }),
      this.prisma.courts.groupBy({
        by: ["sport_category_id"],
        where: { deleted_at: null },
        _count: { _all: true },
      }),
    ]);
    const countOf = new Map(counts.map((c) => [c.sport_category_id, c._count._all]));
    return rows.map((row) => toCategory(row, this.thumbUrl, countOf.get(row.id) ?? 0));
  }

  /** Danh mục đang bật cho website khách, theo thứ tự hiển thị; chỉ tên, slug và ảnh */
  async publicCategories(): Promise<PublicCategoryDto[]> {
    const rows = await this.prisma.sport_categories.findMany({
      where: { is_active: true },
      include: this.categoryInclude,
      orderBy: [{ sort_order: "asc" }, { name: "asc" }],
    });
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      imageUrl: row.media_files ? this.thumbUrl(row.media_files) : null,
    }));
  }

  /** Một danh mục đang bật theo slug; không có hoặc đã ẩn thì 404 */
  async publicCategory(slug: string): Promise<PublicCategoryDetailDto> {
    const row = await this.prisma.sport_categories.findFirst({
      where: { slug, is_active: true },
      include: this.categoryInclude,
    });
    if (!row) throw apiError(404, "category_not_found", "Không tìm thấy danh mục.");
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      description: row.description,
      imageUrl: row.media_files ? this.thumbUrl(row.media_files) : null,
    };
  }

  private async uniqueCategorySlug(name: string) {
    const base = slugify(name) || "danh-muc";
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await this.prisma.sport_categories.findUnique({ where: { slug } }))) return slug;
    }
  }

  async createCategory(input: CategoryInput): Promise<CategoryDto> {
    await this.assertImage(input.imageId);
    const now = new Date();
    const slug = await this.uniqueCategorySlug(input.name);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.sport_categories.create({
        data: {
          name: input.name,
          slug,
          icon: input.icon,
          image_id: input.imageId ? BigInt(input.imageId) : null,
          description: input.description,
          is_active: input.isActive,
          is_outdoor: input.isOutdoor ?? false,
          sort_order: input.sortOrder,
          created_at: now,
          updated_at: now,
        },
        include: this.categoryInclude,
      });
      if (created.image_id) await this.media.syncUsage(tx, [created.image_id]);
      return created;
    });
    return toCategory(row, this.thumbUrl);
  }

  async updateCategory(id: number, input: Partial<CategoryInput>): Promise<CategoryDto> {
    const current = await this.prisma.sport_categories.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "category_not_found", "Không tìm thấy danh mục.");
    await this.assertImage(input.imageId);
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.sport_categories.update({
        where: { id: current.id },
        // Không đổi slug khi đổi tên: slug nằm trong URL công khai
        data: {
          name: input.name,
          icon: input.icon,
          // undefined = giữ ảnh hiện có; null = bỏ ảnh
          image_id:
            input.imageId === undefined ? undefined : input.imageId ? BigInt(input.imageId) : null,
          description: input.description,
          is_active: input.isActive,
          is_outdoor: input.isOutdoor,
          sort_order: input.sortOrder,
          updated_at: new Date(),
        },
        include: this.categoryInclude,
      });
      // Ảnh cũ (nếu đổi hoặc bỏ) và ảnh mới cần tính lại trạng thái "đang dùng"
      const touched = [current.image_id, updated.image_id].filter(
        (value): value is bigint => value !== null,
      );
      await this.media.syncUsage(tx, touched);
      return updated;
    });
    return toCategory(row, this.thumbUrl);
  }

  /* ---------- Tiện ích ---------- */

  async amenities(): Promise<AmenityDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.court_amenities.findMany({ orderBy: [{ sort_order: "asc" }, { name: "asc" }] }),
      this.prisma.court_amenity_assigns.groupBy({ by: ["amenity_id"], _count: { _all: true } }),
    ]);
    const countOf = new Map(counts.map((c) => [c.amenity_id, c._count._all]));
    return rows.map((row) => toAmenity(row, countOf.get(row.id) ?? 0));
  }

  async createAmenity(input: AmenityInput): Promise<AmenityDto> {
    await this.assertAmenityNameFree(input.name);
    const now = new Date();
    const row = await this.prisma.court_amenities.create({
      data: {
        name: input.name,
        icon: input.icon,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        created_at: now,
        updated_at: now,
      },
    });
    return toAmenity(row);
  }

  async updateAmenity(id: number, input: Partial<AmenityInput>): Promise<AmenityDto> {
    const current = await this.prisma.court_amenities.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "amenity_not_found", "Không tìm thấy tiện ích.");
    if (input.name !== undefined) await this.assertAmenityNameFree(input.name, current.id);
    const row = await this.prisma.court_amenities.update({
      where: { id: current.id },
      data: {
        name: input.name,
        icon: input.icon,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        updated_at: new Date(),
      },
    });
    return toAmenity(row);
  }

  private async assertAmenityNameFree(name: string, exceptId?: bigint) {
    const same = await this.prisma.court_amenities.findUnique({ where: { name } });
    if (same && same.id !== exceptId) {
      throw apiError(409, "amenity_name_taken", "Tên tiện ích đã tồn tại.");
    }
  }

  /* ---------- Dịch vụ ---------- */

  async services(): Promise<ServiceDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.court_services.findMany({ orderBy: [{ sort_order: "asc" }, { name: "asc" }] }),
      this.prisma.court_service_assigns.groupBy({ by: ["service_id"], _count: { _all: true } }),
    ]);
    const countOf = new Map(counts.map((c) => [c.service_id, c._count._all]));
    const itemIds = rows.flatMap((row) => (row.warehouse_item_id ? [row.warehouse_item_id] : []));
    const items = itemIds.length
      ? await this.prisma.warehouse_items.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, name: true },
        })
      : [];
    return rows.map((row) =>
      toService(
        row,
        countOf.get(row.id) ?? 0,
        items.find((item) => item.id === row.warehouse_item_id)?.name ?? null,
      ),
    );
  }

  private async assertItem(itemId: number | null | undefined) {
    if (!itemId) return;
    const found = await this.prisma.warehouse_items.count({ where: { id: BigInt(itemId) } });
    if (!found) throw apiError(400, "item_not_found", "Vật tư cho thuê không tồn tại.");
  }

  async createService(input: ServiceInput): Promise<ServiceDto> {
    await this.assertServiceNameFree(input.name);
    await this.assertItem(input.warehouseItemId);
    const now = new Date();
    const row = await this.prisma.court_services.create({
      data: {
        name: input.name,
        description: input.description,
        price: input.price,
        unit: input.unit,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        warehouse_item_id: input.warehouseItemId ? BigInt(input.warehouseItemId) : null,
        created_at: now,
        updated_at: now,
      },
    });
    return toService(row);
  }

  async updateService(id: number, input: Partial<ServiceInput>): Promise<ServiceDto> {
    const current = await this.prisma.court_services.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "service_not_found", "Không tìm thấy dịch vụ.");
    if (input.name !== undefined) await this.assertServiceNameFree(input.name, current.id);
    await this.assertItem(input.warehouseItemId);
    const row = await this.prisma.court_services.update({
      where: { id: current.id },
      data: {
        name: input.name,
        description: input.description,
        price: input.price,
        unit: input.unit,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        ...(input.warehouseItemId !== undefined && {
          warehouse_item_id: input.warehouseItemId ? BigInt(input.warehouseItemId) : null,
        }),
        updated_at: new Date(),
      },
    });
    return toService(row);
  }

  private async assertServiceNameFree(name: string, exceptId?: bigint) {
    const same = await this.prisma.court_services.findUnique({ where: { name } });
    if (same && same.id !== exceptId) {
      throw apiError(409, "service_name_taken", "Tên dịch vụ đã tồn tại.");
    }
  }
}
