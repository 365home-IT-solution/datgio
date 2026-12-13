import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma, media_files } from "../generated/prisma/client.js";
import { MediaService } from "../media/media.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

const url = z
  .string()
  .trim()
  .max(500, "Đường dẫn tối đa 500 ký tự.")
  .refine(
    (value) => !value || /^(https?:\/\/|\/)/.test(value),
    "Đường dẫn bắt đầu bằng http, https hoặc /.",
  )
  .nullish()
  .transform((value) => value || null);
const imageId = z.number().int().positive("Chọn ảnh từ thư viện.");
const sortOrder = z.number().int().min(0).max(100000).default(0);

export const bannerBody = z.object({
  title: z
    .string()
    .trim()
    .max(255, "Tiêu đề tối đa 255 ký tự.")
    .nullish()
    .transform((value) => value || null),
  description: z
    .string()
    .trim()
    .max(2000, "Mô tả tối đa 2000 ký tự.")
    .nullish()
    .transform((value) => value || null),
  url,
  imageId,
  sortOrder,
  isActive: z.boolean().default(true),
});
export const popupBody = z.object({ url, imageId, sortOrder });
export const bannersQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  active: z.enum(["1", "0"]).optional(),
});

const withImage = { media_files: true } satisfies Prisma.bannersInclude;

/**
 * Banner và popup của app/website (như BannerResource và ManagePopups của 365sport): ảnh chọn từ thư viện media, sắp xếp
 * theo `sort_order`. Banner được gắn vào trang app (khối banner), popup là ảnh chào hiện khi mở app.
 */
@Injectable()
export class AppContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private imageUrl = (file: media_files | null): string | null =>
    file ? (this.media.toDto(file).urls.large ?? this.media.toDto(file).urls.medium) : null;

  /** Ảnh phải là ảnh công khai trong thư viện, đã xử lý xong và chưa xoá */
  private async file(id: number) {
    const row = await this.prisma.media_files.findFirst({
      where: { id: BigInt(id), disk: "public", status: "completed", deleted_at: null },
    });
    if (!row) {
      throw apiError(400, "image_not_found", "Ảnh không còn trong thư viện hoặc chưa xử lý xong.");
    }
    return row;
  }

  private bannerDto = (row: Prisma.bannersGetPayload<{ include: typeof withImage }>) => ({
    id: Number(row.id),
    title: row.title,
    description: row.description,
    url: row.url,
    imageId: row.image_id === null ? null : Number(row.image_id),
    imageUrl: this.imageUrl(row.media_files),
    sortOrder: row.sort_order,
    isActive: row.is_active,
  });

  private popupDto = (row: Prisma.popup_imagesGetPayload<{ include: typeof withImage }>) => ({
    id: Number(row.id),
    url: row.url,
    imageId: row.image_id === null ? null : Number(row.image_id),
    imageUrl: this.imageUrl(row.media_files),
    sortOrder: row.sort_order,
  });

  /* ---------- Banner ---------- */

  async banners(query: z.infer<typeof bannersQuery>) {
    const where: Prisma.bannersWhereInput = {
      ...(query.q && { title: { contains: query.q, mode: "insensitive" } }),
      ...(query.active && { is_active: query.active === "1" }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.banners.findMany({
        where,
        include: withImage,
        orderBy: [{ sort_order: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.banners.count({ where }),
    ]);
    return { items: rows.map(this.bannerDto), total, page: query.page, limit: query.limit };
  }

  async createBanner(body: z.infer<typeof bannerBody>) {
    const file = await this.file(body.imageId);
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.banners.create({
        data: {
          title: body.title,
          description: body.description,
          url: body.url,
          image: this.imageUrl(file) ?? "",
          image_id: file.id,
          image_width: file.width,
          image_height: file.height,
          sort_order: body.sortOrder,
          is_active: body.isActive,
          created_at: now,
          updated_at: now,
        },
        include: withImage,
      });
      await this.media.syncUsage(tx, [file.id]);
      return created;
    });
    return this.bannerDto(row);
  }

  async updateBanner(id: number, body: z.infer<typeof bannerBody>) {
    const current = await this.prisma.banners.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "banner_not_found", "Không tìm thấy banner.");
    const file = await this.file(body.imageId);
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.banners.update({
        where: { id: current.id },
        data: {
          title: body.title,
          description: body.description,
          url: body.url,
          image: this.imageUrl(file) ?? "",
          image_id: file.id,
          image_width: file.width,
          image_height: file.height,
          sort_order: body.sortOrder,
          is_active: body.isActive,
          updated_at: new Date(),
        },
        include: withImage,
      });
      await this.media.syncUsage(
        tx,
        [current.image_id, file.id].filter((value): value is bigint => value !== null),
      );
      return updated;
    });
    return this.bannerDto(row);
  }

  async removeBanner(id: number) {
    const current = await this.prisma.banners.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "banner_not_found", "Không tìm thấy banner.");
    await this.prisma.$transaction(async (tx) => {
      await tx.banners.delete({ where: { id: current.id } });
      if (current.image_id) await this.media.syncUsage(tx, [current.image_id]);
    });
    return { id };
  }

  /** Banner đang bật cho app và website, theo thứ tự hiển thị */
  async publicBanners() {
    const rows = await this.prisma.banners.findMany({
      where: { is_active: true },
      include: withImage,
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    return rows
      .map(this.bannerDto)
      .filter((item) => item.imageUrl)
      .map(({ id, title, description, url: link, imageUrl }) => ({
        id,
        title,
        description,
        url: link,
        imageUrl,
      }));
  }

  /* ---------- Popup ---------- */

  async popups() {
    const rows = await this.prisma.popup_images.findMany({
      include: withImage,
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    return { items: rows.map(this.popupDto) };
  }

  async createPopup(body: z.infer<typeof popupBody>) {
    const file = await this.file(body.imageId);
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.popup_images.create({
        data: {
          url: body.url,
          image: this.imageUrl(file) ?? "",
          image_id: file.id,
          image_width: file.width,
          image_height: file.height,
          sort_order: body.sortOrder,
          created_at: now,
          updated_at: now,
        },
        include: withImage,
      });
      await this.media.syncUsage(tx, [file.id]);
      return created;
    });
    return this.popupDto(row);
  }

  async updatePopup(id: number, body: z.infer<typeof popupBody>) {
    const current = await this.prisma.popup_images.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "popup_not_found", "Không tìm thấy popup.");
    const file = await this.file(body.imageId);
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.popup_images.update({
        where: { id: current.id },
        data: {
          url: body.url,
          image: this.imageUrl(file) ?? "",
          image_id: file.id,
          image_width: file.width,
          image_height: file.height,
          sort_order: body.sortOrder,
          updated_at: new Date(),
        },
        include: withImage,
      });
      await this.media.syncUsage(
        tx,
        [current.image_id, file.id].filter((value): value is bigint => value !== null),
      );
      return updated;
    });
    return this.popupDto(row);
  }

  async removePopup(id: number) {
    const current = await this.prisma.popup_images.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "popup_not_found", "Không tìm thấy popup.");
    await this.prisma.$transaction(async (tx) => {
      await tx.popup_images.delete({ where: { id: current.id } });
      if (current.image_id) await this.media.syncUsage(tx, [current.image_id]);
    });
    return { id };
  }

  /** Ảnh popup theo thứ tự admin đã sắp xếp (như `GET /api/v1/popups` của 365sport) */
  async publicPopups() {
    const { items } = await this.popups();
    return items
      .filter((item) => item.imageUrl)
      .map(({ id, imageUrl, url: link, sortOrder: order }) => ({
        id,
        imageUrl,
        url: link,
        sortOrder: order,
      }));
  }
}
