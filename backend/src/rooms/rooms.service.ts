import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { folderUnder } from "../media/media.constants.js";
import { type MediaImageDto, MediaService } from "../media/media.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { newUlid, num, slugify, textToTime, timeToText } from "./values.js";

export type RoomSpecial = { title: string; description: string | null; icon: string | null };

/** Ảnh phòng gửi lên khi lưu: thứ tự trong mảng = thứ tự hiện (ảnh đầu là ảnh bìa) */
export type RoomPhotoInput = {
  id: number;
  altText: string | null;
  title: string | null;
  caption: string | null;
};

/** media_attachments của ảnh phòng */
const ROOM_PHOTOS = { attachable_type: "room", collection: "gallery" } as const;

/** Dòng trong danh sách phòng */
export type RoomSummaryDto = {
  id: string;
  name: string;
  slug: string;
  thumbnailColor: string | null;
  branch: { id: number; name: string } | null;
  roomType: { id: number; name: string } | null;
  price: number | null;
  priceUnit: string | null;
  isActive: boolean;
  isTrend: boolean;
  amenityCount: number;
  /** Ảnh bìa (bản 400px), null nếu chưa có ảnh */
  coverUrl: string | null;
  updatedAt: string | null;
};

export type RoomDto = RoomSummaryDto & {
  bedType: string | null;
  areaSqm: number | null;
  shortDescription: string | null;
  description: string | null;
  fullDayPrice: number | null;
  discount: number | null;
  vat: number | null;
  wifi: string | null;
  hotline: string | null;
  address: string | null;
  checkin: string | null;
  checkout: string | null;
  depositOneNight: number | null;
  depositMultiNight: number | null;
  depositMinNights: number | null;
  amenityIds: number[];
  specials: RoomSpecial[];
  photos: MediaImageDto[];
};

export type RoomInput = {
  name: string;
  branchId: number | null;
  roomTypeId: number | null;
  bedType: string | null;
  areaSqm: number | null;
  shortDescription: string | null;
  description: string | null;
  price: number | null;
  priceUnit: string | null;
  fullDayPrice: number | null;
  discount: number | null;
  vat: number | null;
  wifi: string | null;
  hotline: string | null;
  address: string | null;
  checkin: string | null;
  checkout: string | null;
  depositOneNight: number | null;
  depositMultiNight: number | null;
  depositMinNights: number | null;
  isActive: boolean;
  isTrend: boolean;
  amenityIds: number[];
  specials: RoomSpecial[];
  photos: RoomPhotoInput[];
};

export type RoomFilter = {
  q?: string;
  branchId?: number;
  status?: "active" | "hidden";
  page: number;
  limit: number;
};

const SUMMARY_INCLUDE = {
  branches_rooms_branch_idTobranches: { select: { id: true, name: true } },
  room_types: { select: { id: true, name: true } },
  _count: { select: { room_amenity_assigns: true } },
} satisfies Prisma.roomsInclude;

type SummaryRow = Prisma.roomsGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

const toSummary = (row: SummaryRow, coverUrl: string | null = null): RoomSummaryDto => {
  const branch = row.branches_rooms_branch_idTobranches;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    thumbnailColor: row.thumbnail_color,
    branch: branch ? { id: Number(branch.id), name: branch.name } : null,
    roomType: row.room_types ? { id: Number(row.room_types.id), name: row.room_types.name } : null,
    price: num(row.price),
    priceUnit: row.price_unit,
    isActive: row.is_active,
    isTrend: row.is_trend,
    amenityCount: row._count.room_amenity_assigns,
    coverUrl,
    updatedAt: row.updated_at?.toISOString() ?? null,
  };
};

const toData = (input: Partial<RoomInput>) => ({
  name: input.name,
  branch_id: input.branchId === undefined ? undefined : input.branchId && BigInt(input.branchId),
  room_type_id:
    input.roomTypeId === undefined ? undefined : input.roomTypeId && BigInt(input.roomTypeId),
  bed_type: input.bedType,
  room_area_sqm: input.areaSqm,
  short_description: input.shortDescription,
  description: input.description,
  price: input.price,
  price_unit: input.priceUnit,
  full_day_price: input.fullDayPrice,
  discount: input.discount,
  vat: input.vat,
  wifi: input.wifi,
  hotline: input.hotline,
  address: input.address,
  default_checkin: textToTime(input.checkin),
  default_checkout: textToTime(input.checkout),
  deposit_1_night: input.depositOneNight,
  deposit_multi_night: input.depositMultiNight,
  deposit_min_nights: input.depositMinNights,
  is_active: input.isActive,
  is_trend: input.isTrend,
});

/**
 * Phòng (`rooms`, chưa xoá) kèm tiện ích (`room_amenity_assigns`), đặc điểm (`room_specials`) và ảnh
 * (`media_attachments` loại `room`, bộ `gallery`; ảnh đầu là ảnh bìa)
 */
@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  /** Ảnh của các phòng (theo thứ tự), một truy vấn cho cả danh sách */
  private async photosOf(roomIds: string[]) {
    const links = roomIds.length
      ? await this.prisma.media_attachments.findMany({
          where: {
            ...ROOM_PHOTOS,
            attachable_id: { in: roomIds },
            media_files: { deleted_at: null },
          },
          include: { media_files: true },
          orderBy: [{ sort_order: "asc" }, { id: "asc" }],
        })
      : [];
    const byRoom = new Map<string, MediaImageDto[]>();
    for (const link of links) {
      const list = byRoom.get(link.attachable_id) ?? [];
      list.push(this.media.toDto(link.media_files));
      byRoom.set(link.attachable_id, list);
    }
    return byRoom;
  }

  async list(filter: RoomFilter) {
    const where: Prisma.roomsWhereInput = {
      deleted_at: null,
      ...(filter.branchId && { branch_id: BigInt(filter.branchId) }),
      ...(filter.status && { is_active: filter.status === "active" }),
      ...(filter.q && {
        OR: [
          { name: { contains: filter.q, mode: "insensitive" } },
          { slug: { contains: slugify(filter.q) } },
          { home_code: { contains: filter.q, mode: "insensitive" } },
        ],
      }),
    };
    const [rows, total, active] = await Promise.all([
      this.prisma.rooms.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [{ updated_at: { sort: "desc", nulls: "last" } }, { name: "asc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.rooms.count({ where }),
      this.prisma.rooms.count({ where: { ...where, is_active: true } }),
    ]);
    const photos = await this.photosOf(rows.map((r) => r.id));
    const items = rows.map((row) => {
      const cover = photos.get(row.id)?.find((p) => p.urls.thumb);
      return toSummary(row, cover?.urls.thumb ?? null);
    });
    return { items, total, active, page: filter.page, limit: filter.limit };
  }

  /** Số liệu cho trang Tổng quan admin */
  async stats() {
    const live = { deleted_at: null };
    const [total, active, noBranch, noPrice, branches, roomTypes] = await Promise.all([
      this.prisma.rooms.count({ where: live }),
      this.prisma.rooms.count({ where: { ...live, is_active: true } }),
      this.prisma.rooms.count({ where: { ...live, branch_id: null } }),
      this.prisma.rooms.count({ where: { ...live, OR: [{ price: null }, { price: 0 }] } }),
      this.prisma.branches.count({ where: live }),
      this.prisma.room_types.count(),
    ]);
    const emptyBranches = await this.prisma.branches.count({
      where: { ...live, rooms_rooms_branch_idTobranches: { none: live } },
    });
    return {
      total,
      active,
      hidden: total - active,
      noBranch,
      noPrice,
      branches,
      emptyBranches,
      roomTypes,
    };
  }

  async get(id: string): Promise<RoomDto> {
    const row = await this.prisma.rooms.findFirst({
      where: { id, deleted_at: null },
      include: {
        ...SUMMARY_INCLUDE,
        room_amenity_assigns: { select: { amenity_id: true } },
        room_specials: { orderBy: { sort_order: "asc" } },
      },
    });
    if (!row) throw apiError(404, "room_not_found", "Không tìm thấy phòng.");
    const photos = (await this.photosOf([row.id])).get(row.id) ?? [];
    const summary = toSummary(row, photos.find((p) => p.urls.thumb)?.urls.thumb ?? null);
    return {
      ...summary,
      bedType: row.bed_type,
      areaSqm: num(row.room_area_sqm),
      shortDescription: row.short_description,
      description: row.description,
      fullDayPrice: num(row.full_day_price),
      discount: num(row.discount),
      vat: num(row.vat),
      wifi: row.wifi,
      hotline: row.hotline,
      address: row.address,
      checkin: timeToText(row.default_checkin),
      checkout: timeToText(row.default_checkout),
      depositOneNight: row.deposit_1_night,
      depositMultiNight: row.deposit_multi_night,
      depositMinNights: row.deposit_min_nights,
      amenityIds: row.room_amenity_assigns.map((a) => Number(a.amenity_id)),
      specials: row.room_specials.map((s) => ({
        title: s.title,
        description: s.short_description,
        icon: s.icon,
      })),
      photos,
    };
  }

  /** Chi nhánh / loại phòng / tiện ích phải tồn tại (báo lỗi rõ thay vì lỗi khoá ngoại) */
  private async checkRefs(input: Partial<RoomInput>) {
    if (input.branchId) {
      const branch = await this.prisma.branches.findFirst({
        where: { id: BigInt(input.branchId), deleted_at: null },
      });
      if (!branch) throw apiError(400, "branch_not_found", "Chi nhánh không tồn tại.");
    }
    if (input.roomTypeId) {
      const type = await this.prisma.room_types.findUnique({
        where: { id: BigInt(input.roomTypeId) },
      });
      if (!type) throw apiError(400, "room_type_not_found", "Loại phòng không tồn tại.");
    }
    if (input.amenityIds?.length) {
      const found = await this.prisma.room_amenities.count({
        where: { id: { in: input.amenityIds.map(BigInt) } },
      });
      if (found !== new Set(input.amenityIds).size) {
        throw apiError(400, "amenity_not_found", "Có tiện ích không tồn tại.");
      }
    }
    if (input.photos?.length) {
      const ids = [...new Set(input.photos.map((p) => p.id))];
      if (ids.length !== input.photos.length) {
        throw apiError(400, "duplicate_photo", "Có ảnh bị trùng.");
      }
      // Chỉ nhận ảnh công khai thư mục phòng hoặc Khác, chưa xoá, không lỗi
      const found = await this.prisma.media_files.count({
        where: {
          id: { in: ids.map(BigInt) },
          disk: "public",
          // Ảnh thư mục phòng, hoặc "Khác" (ảnh dùng chung đã có trong thư viện)
          ...folderUnder(["rooms", "other"]),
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
    const base = slugify(name) || "phong";
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await this.prisma.rooms.findUnique({ where: { slug } }))) return slug;
    }
  }

  /** Ghi lại toàn bộ tiện ích, đặc điểm và ảnh của phòng (khi có trong input) */
  private async writeRelations(
    tx: Prisma.TransactionClient,
    roomId: string,
    input: Partial<RoomInput>,
    now: Date,
  ) {
    if (input.amenityIds) {
      await tx.room_amenity_assigns.deleteMany({ where: { room_id: roomId } });
      await tx.room_amenity_assigns.createMany({
        data: [...new Set(input.amenityIds)].map((id) => ({
          room_id: roomId,
          amenity_id: BigInt(id),
        })),
      });
    }
    if (input.specials) {
      await tx.room_specials.deleteMany({ where: { room_id: roomId } });
      await tx.room_specials.createMany({
        data: input.specials.map((s, i) => ({
          room_id: roomId,
          title: s.title,
          short_description: s.description,
          icon: s.icon,
          sort_order: i,
          created_at: now,
          updated_at: now,
        })),
      });
    }
    if (input.photos) {
      // Ảnh đang gắn trước khi lưu: ảnh bị gỡ cần tính lại is_used
      const previous = await tx.media_attachments.findMany({
        where: { ...ROOM_PHOTOS, attachable_id: roomId },
        select: { media_file_id: true },
      });
      await tx.media_attachments.deleteMany({ where: { ...ROOM_PHOTOS, attachable_id: roomId } });
      await tx.media_attachments.createMany({
        data: input.photos.map((photo, i) => ({
          ...ROOM_PHOTOS,
          attachable_id: roomId,
          media_file_id: BigInt(photo.id),
          sort_order: BigInt(i),
          created_at: now,
          updated_at: now,
        })),
      });
      // Ảnh đầu là ảnh bìa: lưu ở rooms.thumbnail_id để danh sách lấy nhanh, không cần JOIN
      await tx.rooms.update({
        where: { id: roomId },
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

  async create(input: RoomInput): Promise<RoomDto> {
    await this.checkRefs(input);
    const id = newUlid();
    const now = new Date();
    const slug = await this.uniqueSlug(input.name);
    await this.prisma.$transaction(async (tx) => {
      await tx.rooms.create({
        data: { ...toData(input), id, name: input.name, slug, created_at: now, updated_at: now },
      });
      await this.writeRelations(tx, id, input, now);
    });
    return this.get(id);
  }

  async update(id: string, input: Partial<RoomInput>): Promise<RoomDto> {
    const current = await this.prisma.rooms.findFirst({ where: { id, deleted_at: null } });
    if (!current) throw apiError(404, "room_not_found", "Không tìm thấy phòng.");
    await this.checkRefs(input);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Không đổi slug khi đổi tên: slug nằm trong URL công khai của phòng
      await tx.rooms.update({ where: { id }, data: { ...toData(input), updated_at: now } });
      await this.writeRelations(tx, id, input, now);
    });
    return this.get(id);
  }
}
