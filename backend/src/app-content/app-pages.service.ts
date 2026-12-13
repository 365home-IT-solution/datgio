import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { CourtsService } from "../courts/courts.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { slugify, zPage } from "../common/values.js";
import { AppContentService } from "./app-content.service.js";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);
const link = z
  .string()
  .trim()
  .max(255, "Đường dẫn tối đa 255 ký tự.")
  .refine((v) => !v || /^(https?:\/\/|\/)/.test(v), "Đường dẫn bắt đầu bằng http, https hoặc /.")
  .nullish()
  .transform((value) => value || null);
const layout = z.enum(["horizontal_scroll", "grid", "list"]).default("horizontal_scroll");

const listFields = {
  title: text(255),
  subtitle: text(255),
  layout,
  showArrow: z.boolean().default(true),
  viewAllUrl: link,
  limit: z.number().int().min(1).max(30).default(10),
};

/** Khối nội dung của một trang app: banner, danh sách sân hoặc khuyến mãi */
export const blockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("banner"),
    bannerIds: z.array(z.number().int().positive()).min(1, "Chọn ít nhất một banner.").max(20),
  }),
  z.object({
    type: z.literal("court_list"),
    ...listFields,
    /** fixed: sân chọn tay; featured: sân nổi bật; by_region: sân theo khu vực của khách (?province=) */
    source: z.enum(["fixed", "featured", "by_region"]).default("fixed"),
    courtIds: z.array(z.number().int().positive()).max(30).default([]),
  }),
  z.object({ type: z.literal("promotion_list"), ...listFields }),
]);
export type Block = z.infer<typeof blockSchema>;

export const pageBody = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9-]{0,98}$/,
      "Mã trang gồm chữ thường, số, gạch ngang (tối đa 100 ký tự).",
    ),
  name: z.string().trim().min(1, "Nhập tên trang.").max(255),
  description: text(2000),
  isActive: z.boolean().default(true),
  blocks: z.array(blockSchema).max(30, "Tối đa 30 khối."),
});
export const pagesQuery = zPage.extend({ q: z.string().trim().max(100).optional() });

/** Khối lưu theo dạng của 365sport (`content`: [{ type, data }], khoá snake_case) để dùng chung dữ liệu */
const toStored = (block: Block) => {
  if (block.type === "banner") {
    return { type: "banner", data: { items: block.bannerIds.map((id) => ({ banner_id: id })) } };
  }
  const common = {
    title: block.title,
    subtitle: block.subtitle,
    layout: block.layout,
    show_arrow: block.showArrow,
    view_all_url: block.viewAllUrl,
    limit: block.limit,
  };
  return block.type === "court_list"
    ? {
        type: "court_list",
        data: {
          ...common,
          display_mode: block.source,
          court_ids: block.courtIds,
        },
      }
    : { type: "promotion_list", data: common };
};

type Stored = { type?: string; data?: Record<string, unknown> };
const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const ids = (v: unknown) =>
  Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];

const fromStored = (raw: unknown): Block[] => {
  const out: Block[] = [];
  for (const item of Array.isArray(raw) ? (raw as Stored[]) : []) {
    const data = item.data ?? {};
    if (item.type === "banner") {
      const bannerIds = ids(
        (Array.isArray(data.items) ? data.items : []).map(
          (i: { banner_id?: unknown }) => i.banner_id,
        ),
      );
      if (bannerIds.length) out.push({ type: "banner", bannerIds });
      continue;
    }
    const common = {
      title: str(data.title),
      subtitle: str(data.subtitle),
      layout: (["grid", "list"].includes(String(data.layout))
        ? data.layout
        : "horizontal_scroll") as "grid" | "list" | "horizontal_scroll",
      showArrow: data.show_arrow !== false,
      viewAllUrl: str(data.view_all_url),
      limit: Math.min(30, Math.max(1, Number(data.limit) || 10)),
    };
    if (item.type === "court_list" || item.type === "room_list") {
      const mode = String(data.display_mode);
      out.push({
        type: "court_list",
        ...common,
        source: mode === "featured" || mode === "by_region" ? mode : "fixed",
        courtIds: ids(data.court_ids ?? data.room_ids),
      });
    } else if (item.type === "promotion_list") out.push({ type: "promotion_list", ...common });
  }
  return out;
};

type Row = Prisma.app_pagesGetPayload<object>;

/**
 * Trang app (như AppPageResource của 365Home): admin ghép các khối banner, danh sách sân và khuyến mãi; app và website
 * đọc trang đã ghép qua `GET /public/app-pages/:slug` (trang `home` là trang chủ).
 */
@Injectable()
export class AppPagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: AppContentService,
    private readonly courts: CourtsService,
  ) {}

  private dto = (row: Row) => ({
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    blocks: fromStored(row.content),
    updatedAt: row.updated_at?.toISOString() ?? null,
  });

  async list(query: z.infer<typeof pagesQuery>) {
    const where: Prisma.app_pagesWhereInput = query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { slug: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.app_pages.findMany({
        where,
        orderBy: [{ slug: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.app_pages.count({ where }),
    ]);
    return { items: rows.map(this.dto), total, page: query.page, limit: query.limit };
  }

  /** Banner và sân có thể chọn vào khối (cho form admin) */
  async options() {
    const [banners, courts] = await Promise.all([
      this.prisma.banners.findMany({
        orderBy: [{ sort_order: "asc" }, { id: "asc" }],
        select: { id: true, title: true, is_active: true },
        take: 200,
      }),
      this.prisma.courts.findMany({
        where: { deleted_at: null, is_active: true },
        orderBy: [{ name: "asc" }],
        select: { id: true, name: true },
        take: 500,
      }),
    ]);
    return {
      banners: banners.map((b) => ({
        id: Number(b.id),
        title: b.title ?? `Banner ${b.id}`,
        isActive: b.is_active,
      })),
      courts: courts.map((c) => ({ id: Number(c.id), name: c.name })),
    };
  }

  private async assertRefs(blocks: Block[]) {
    const bannerIds = blocks.flatMap((b) => (b.type === "banner" ? b.bannerIds : []));
    const courtIds = blocks.flatMap((b) => (b.type === "court_list" ? b.courtIds : []));
    if (bannerIds.length) {
      const found = await this.prisma.banners.count({
        where: { id: { in: [...new Set(bannerIds)].map(BigInt) } },
      });
      if (found !== new Set(bannerIds).size) {
        throw apiError(422, "banner_not_found", "Có banner được chọn không còn tồn tại.");
      }
    }
    if (courtIds.length) {
      const found = await this.prisma.courts.count({
        where: { id: { in: [...new Set(courtIds)].map(BigInt) }, deleted_at: null },
      });
      if (found !== new Set(courtIds).size) {
        throw apiError(422, "court_not_found", "Có sân được chọn không còn tồn tại.");
      }
    }
    for (const block of blocks) {
      if (block.type === "court_list" && block.source === "fixed" && block.courtIds.length === 0) {
        throw apiError(422, "court_list_empty", "Khối sân chọn tay phải có ít nhất một sân.");
      }
    }
  }

  async create(body: z.infer<typeof pageBody>) {
    await this.assertRefs(body.blocks);
    const now = new Date();
    try {
      const row = await this.prisma.app_pages.create({
        data: {
          slug: body.slug,
          name: body.name,
          description: body.description,
          is_active: body.isActive,
          content: body.blocks.map(toStored),
          created_at: now,
          updated_at: now,
        },
      });
      return this.dto(row);
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw apiError(409, "slug_taken", "Mã trang này đã được dùng.");
      }
      throw error;
    }
  }

  async update(id: number, body: z.infer<typeof pageBody>) {
    const current = await this.prisma.app_pages.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "page_not_found", "Không tìm thấy trang.");
    if (current.slug === "home" && (body.slug !== "home" || !body.isActive)) {
      throw apiError(409, "home_locked", "Trang chủ phải giữ mã home và luôn bật.");
    }
    await this.assertRefs(body.blocks);
    try {
      const row = await this.prisma.app_pages.update({
        where: { id: current.id },
        data: {
          slug: body.slug,
          name: body.name,
          description: body.description,
          is_active: body.isActive,
          content: body.blocks.map(toStored),
          updated_at: new Date(),
        },
      });
      return this.dto(row);
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw apiError(409, "slug_taken", "Mã trang này đã được dùng.");
      }
      throw error;
    }
  }

  async remove(id: number) {
    const current = await this.prisma.app_pages.findUnique({ where: { id: BigInt(id) } });
    if (!current) throw apiError(404, "page_not_found", "Không tìm thấy trang.");
    if (current.slug === "home") throw apiError(409, "home_locked", "Không xoá được trang chủ.");
    await this.prisma.app_pages.delete({ where: { id: current.id } });
    return { id };
  }

  /** Trang đã ghép cho app và website; khối rỗng (không còn banner, sân, khuyến mãi) được bỏ qua */
  async publicPage(slug: string, province?: string) {
    const row = await this.prisma.app_pages.findFirst({ where: { slug, is_active: true } });
    if (!row) throw apiError(404, "page_not_found", "Không tìm thấy trang.");
    const blocks = fromStored(row.content);
    const banners = blocks.some((b) => b.type === "banner")
      ? await this.content.publicBanners()
      : [];
    const byId = new Map(banners.map((b) => [b.id, b]));
    const wanted = province ? slugify(province) : null;
    const sections: unknown[] = [];
    for (const block of blocks) {
      if (block.type === "banner") {
        const items = block.bannerIds.flatMap((id) => byId.get(id) ?? []);
        if (items.length) sections.push({ type: "banner", items });
        continue;
      }
      const base = {
        title: block.title,
        subtitle: block.subtitle,
        layout: block.layout,
        showArrow: block.showArrow,
        viewAllUrl: block.viewAllUrl,
      };
      if (block.type === "court_list") {
        if (block.source === "by_region" && !wanted) continue;
        const where: Prisma.courtsWhereInput =
          block.source === "fixed"
            ? { id: { in: block.courtIds.map(BigInt) } }
            : block.source === "featured"
              ? { is_featured: true }
              : {};
        let courts = await this.courts.publicList(
          where,
          block.source === "by_region" ? 200 : block.limit,
        );
        if (block.source === "fixed") {
          const order = new Map(block.courtIds.map((id, index) => [id, index]));
          courts = courts.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        }
        if (block.source === "by_region") {
          courts = courts
            .filter((c) => c.provinceName && slugify(c.provinceName) === wanted)
            .slice(0, block.limit);
        }
        if (courts.length) sections.push({ type: "court_list", ...base, courts });
      } else {
        const now = new Date();
        const rows = await this.prisma.court_promotions.findMany({
          where: { is_active: true, start_at: { lte: now }, end_at: { gte: now } },
          orderBy: [{ end_at: "asc" }, { id: "desc" }],
          take: block.limit,
        });
        const promotions = rows.map((p) => ({
          id: Number(p.id),
          name: p.name,
          description: p.description,
          label: p.label_client,
          type: p.type,
          value: Number(p.value),
          endAt: p.end_at.toISOString(),
        }));
        if (promotions.length) sections.push({ type: "promotion_list", ...base, promotions });
      }
    }
    return { slug: row.slug, name: row.name, description: row.description, sections };
  }
}
