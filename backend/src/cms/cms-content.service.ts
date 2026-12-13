import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { slugify } from "../common/values.js";
import type { faqBody, pageBody, searchQuery } from "./cms.schemas.js";

type QaItem = { question: string; answer: string };

const parse = <T>(text: string | null, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Bộ hỏi đáp (FAQ) và trang tĩnh (như module QA và Page của 365sport) */
@Injectable()
export class CmsContentService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------------- Hỏi đáp ---------------- */

  private faqItem(row: {
    id: bigint;
    name: string;
    slug: string;
    categories: string | null;
    status: string;
    qa_data: string | null;
    updated_at: Date | null;
  }) {
    const items = parse<QaItem[]>(row.qa_data, []);
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      categories: parse<string[]>(row.categories, []),
      status: row.status,
      items,
      itemCount: items.length,
      updatedAt: row.updated_at?.toISOString() ?? null,
    };
  }

  async faqs(query: z.infer<typeof searchQuery>) {
    const where = query.search
      ? { name: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.faqs.count({ where }),
      this.prisma.faqs.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      items: rows.map((row) => this.faqItem(row)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private async uniqueSlug(base: string, exceptId?: bigint) {
    const root = slugify(base) || "hoi-dap";
    for (let n = 0; n < 50; n++) {
      const slug = n === 0 ? root : `${root}-${n + 1}`;
      const clash = await this.prisma.faqs.findFirst({
        where: { slug, ...(exceptId && { id: { not: exceptId } }) },
        select: { id: true },
      });
      if (!clash) return slug;
    }
    throw apiError(409, "slug_taken", "Không tạo được đường dẫn không trùng. Hãy đổi tên.");
  }

  async saveFaq(id: number | null, body: z.infer<typeof faqBody>) {
    const now = new Date();
    const existing =
      id === null ? null : await this.prisma.faqs.findUnique({ where: { id: BigInt(id) } });
    if (id !== null && !existing)
      throw apiError(404, "faq_not_found", "Không tìm thấy bộ hỏi đáp.");
    const slug = body.slug ? slugify(body.slug) : await this.uniqueSlug(body.name, existing?.id);
    if (!slug) throw apiError(400, "invalid_slug", "Đường dẫn chưa hợp lệ.");
    const clash = await this.prisma.faqs.findFirst({
      where: { slug, ...(existing && { id: { not: existing.id } }) },
      select: { id: true },
    });
    if (clash) throw apiError(409, "slug_taken", "Đường dẫn này đã có bộ hỏi đáp khác dùng.");
    const data = {
      name: body.name,
      slug,
      categories: JSON.stringify(body.categories),
      status: body.status,
      qa_data: JSON.stringify(body.items),
      updated_at: now,
    };
    const row = existing
      ? await this.prisma.faqs.update({ where: { id: existing.id }, data })
      : await this.prisma.faqs.create({ data: { ...data, created_at: now } });
    return this.faqItem(row);
  }

  async removeFaq(id: number) {
    const found = await this.prisma.faqs.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "faq_not_found", "Không tìm thấy bộ hỏi đáp.");
    await this.prisma.faqs.delete({ where: { id: found.id } });
    return { id };
  }

  async publicFaq(slug: string) {
    const row = await this.prisma.faqs.findFirst({ where: { slug, status: "published" } });
    if (!row) throw apiError(404, "faq_not_found", "Không tìm thấy bộ hỏi đáp.");
    const item = this.faqItem(row);
    return { name: item.name, slug: item.slug, categories: item.categories, items: item.items };
  }

  /* ---------------- Trang tĩnh ---------------- */

  async pages(query: z.infer<typeof searchQuery>) {
    const where = query.search
      ? { title: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.pages.count({ where }),
      this.prisma.pages.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { _count: { select: { component_pages: true, menu_items: true } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        title: row.title,
        blockCount: row._count.component_pages,
        menuCount: row._count.menu_items,
        updatedAt: row.updated_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async pageOptions() {
    const rows = await this.prisma.pages.findMany({
      orderBy: { title: "asc" },
      take: 500,
      select: { id: true, title: true },
    });
    return rows.map((row) => ({ id: Number(row.id), title: row.title }));
  }

  async savePage(id: number | null, body: z.infer<typeof pageBody>) {
    const now = new Date();
    if (id === null) {
      const row = await this.prisma.pages.create({
        data: { title: body.title, created_at: now, updated_at: now },
      });
      return { id: Number(row.id), title: row.title };
    }
    const found = await this.prisma.pages.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "page_not_found", "Không tìm thấy trang.");
    const row = await this.prisma.pages.update({
      where: { id: found.id },
      data: { title: body.title, updated_at: now },
    });
    return { id: Number(row.id), title: row.title };
  }

  async removePage(id: number) {
    const page = await this.prisma.pages.findUnique({
      where: { id: BigInt(id) },
      include: { _count: { select: { component_pages: true } } },
    });
    if (!page) throw apiError(404, "page_not_found", "Không tìm thấy trang.");
    if (page._count.component_pages > 0) {
      throw apiError(409, "page_in_use", "Trang đang có khối nội dung. Xoá các khối trước.");
    }
    // Mục menu trỏ tới trang này giữ lại nhưng bỏ liên kết trang
    await this.prisma.$transaction([
      this.prisma.menu_items.updateMany({ where: { page_id: page.id }, data: { page_id: null } }),
      this.prisma.pages.delete({ where: { id: page.id } }),
    ]);
    return { id };
  }
}
