import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

const MAX_ITEMS = 30;

const noticeItem = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Nhập tiêu đề của mục.")
    .max(255, "Tiêu đề mục tối đa 255 ký tự."),
  /** Đường dẫn ảnh (thường lấy từ thư viện ảnh), có thể bỏ trống */
  image: z
    .string()
    .trim()
    .max(500, "Đường dẫn ảnh tối đa 500 ký tự.")
    .nullish()
    .transform((value) => value || null),
});

export const noticeBody = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Nhập tiêu đề chính.")
    .max(255, "Tiêu đề chính tối đa 255 ký tự."),
  description: z
    .string()
    .trim()
    .max(255, "Tiêu đề phụ tối đa 255 ký tự.")
    .nullish()
    .transform((value) => value || null),
  items: z.array(noticeItem).max(MAX_ITEMS, `Tối đa ${MAX_ITEMS} mục.`).default([]),
});

export const noticesQuery = zPage.extend({ q: z.string().trim().max(100).optional() });

type Row = Prisma.ask_usersGetPayload<object>;
type Item = { title: string; image: string | null };

const itemsOf = (row: Row): Item[] =>
  Array.isArray(row.items)
    ? (row.items as { title?: unknown; image?: unknown }[]).map((item) => ({
        title: typeof item.title === "string" ? item.title : "",
        image: typeof item.image === "string" && item.image ? item.image : null,
      }))
    : [];

const toDto = (row: Row) => ({
  id: Number(row.id),
  title: row.title,
  description: row.description,
  items: itemsOf(row),
  updatedAt: row.updated_at?.toISOString() ?? null,
});

/**
 * Thông báo nội dung vào ứng dụng (như `AskUser` của 365sport): một tiêu đề chính, tiêu đề phụ và danh sách mục gồm ảnh
 * và tiêu đề. Admin soạn, ứng dụng khách đọc công khai theo mã.
 */
@Injectable()
export class AppNoticesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: z.infer<typeof noticesQuery>) {
    const where: Prisma.ask_usersWhereInput = query.q
      ? { title: { contains: query.q, mode: "insensitive" } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.ask_users.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.ask_users.count({ where }),
    ]);
    return { items: rows.map(toDto), total, page: query.page, limit: query.limit };
  }

  async get(id: number) {
    const row = await this.prisma.ask_users.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "notice_not_found", "Không tìm thấy thông báo.");
    return toDto(row);
  }

  async create(body: z.infer<typeof noticeBody>) {
    const now = new Date();
    const row = await this.prisma.ask_users.create({
      data: {
        title: body.title,
        description: body.description,
        items: body.items,
        created_at: now,
        updated_at: now,
      },
    });
    return toDto(row);
  }

  async update(id: number, body: z.infer<typeof noticeBody>) {
    const done = await this.prisma.ask_users.updateMany({
      where: { id: BigInt(id) },
      data: {
        title: body.title,
        description: body.description,
        items: body.items,
        updated_at: new Date(),
      },
    });
    if (done.count === 0) throw apiError(404, "notice_not_found", "Không tìm thấy thông báo.");
    return this.get(id);
  }

  async remove(id: number) {
    const done = await this.prisma.ask_users.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "notice_not_found", "Không tìm thấy thông báo.");
    return { id };
  }
}
