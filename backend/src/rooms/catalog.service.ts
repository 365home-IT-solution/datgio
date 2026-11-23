import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { room_amenities, room_types } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { slugify } from "./values.js";

export type RoomTypeDto = {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  roomCount: number;
};

export type AmenityDto = {
  id: number;
  name: string;
  type: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  roomCount: number;
};

export type RoomTypeInput = {
  name: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
};

export type AmenityInput = RoomTypeInput & { type: string };

const toRoomType = (row: room_types, roomCount = 0): RoomTypeDto => ({
  id: Number(row.id),
  name: row.name,
  slug: row.slug,
  icon: row.icon,
  isActive: row.is_active,
  sortOrder: row.sort_order,
  roomCount,
});

const toAmenity = (row: room_amenities, roomCount = 0): AmenityDto => ({
  id: Number(row.id),
  name: row.name,
  type: row.amenity_type,
  icon: row.icon,
  isActive: row.is_active,
  sortOrder: row.sort_order,
  roomCount,
});

/** Danh mục dùng khi tạo phòng: loại phòng (`room_types`) và tiện ích (`room_amenities`) */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------- Loại phòng ---------- */

  async roomTypes(): Promise<RoomTypeDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.room_types.findMany({ orderBy: [{ sort_order: "asc" }, { name: "asc" }] }),
      this.prisma.rooms.groupBy({
        by: ["room_type_id"],
        where: { deleted_at: null },
        _count: { _all: true },
      }),
    ]);
    const countOf = new Map(counts.map((c) => [c.room_type_id, c._count._all]));
    return rows.map((row) => toRoomType(row, countOf.get(row.id) ?? 0));
  }

  private async uniqueTypeSlug(name: string) {
    const base = slugify(name) || "loai-phong";
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await this.prisma.room_types.findUnique({ where: { slug } }))) return slug;
    }
  }

  async createRoomType(input: RoomTypeInput): Promise<RoomTypeDto> {
    const now = new Date();
    const row = await this.prisma.room_types.create({
      data: {
        name: input.name,
        slug: await this.uniqueTypeSlug(input.name),
        icon: input.icon,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        created_at: now,
        updated_at: now,
      },
    });
    return toRoomType(row);
  }

  async updateRoomType(id: number, input: Partial<RoomTypeInput>): Promise<RoomTypeDto> {
    const current = await this.prisma.room_types.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "room_type_not_found", "Không tìm thấy loại phòng.");
    const row = await this.prisma.room_types.update({
      where: { id: current.id },
      // Không đổi slug khi đổi tên: slug nằm trong URL công khai
      data: {
        name: input.name,
        icon: input.icon,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        updated_at: new Date(),
      },
    });
    return toRoomType(row);
  }

  /* ---------- Tiện ích ---------- */

  async amenities(): Promise<AmenityDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.room_amenities.findMany({
        where: { partner_id: null },
        orderBy: [{ amenity_type: "asc" }, { sort_order: "asc" }, { name: "asc" }],
      }),
      this.prisma.room_amenity_assigns.groupBy({ by: ["amenity_id"], _count: { _all: true } }),
    ]);
    const countOf = new Map(counts.map((c) => [c.amenity_id, c._count._all]));
    return rows.map((row) => toAmenity(row, countOf.get(row.id) ?? 0));
  }

  async createAmenity(input: AmenityInput): Promise<AmenityDto> {
    const now = new Date();
    const row = await this.prisma.room_amenities.create({
      data: {
        name: input.name,
        amenity_type: input.type,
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
    const current = await this.prisma.room_amenities.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "amenity_not_found", "Không tìm thấy tiện ích.");
    const row = await this.prisma.room_amenities.update({
      where: { id: current.id },
      data: {
        name: input.name,
        amenity_type: input.type,
        icon: input.icon,
        is_active: input.isActive,
        sort_order: input.sortOrder,
        updated_at: new Date(),
      },
    });
    return toAmenity(row);
  }
}
