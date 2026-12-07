import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { CmsMenusService } from "./cms-menus.service.js";
import type { businessBody, footerBody, searchQuery } from "./cms.schemas.js";

type Business = z.infer<typeof businessBody>;
type Footer = z.infer<typeof footerBody>;
type Search = z.infer<typeof searchQuery>;

const isUnique = (error: unknown) => (error as { code?: string })?.code === "P2002";

/**
 * Thông tin công ty và chân trang website (như hai module Business, Footer của 365sport). Chân trang gồm các cột
 * (văn bản, ảnh, nhúng iframe, bản đồ, công ty, menu, mạng xã hội); chỉ một chân trang được bật tại một thời điểm.
 */
@Injectable()
export class CmsCompanyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menus: CmsMenusService,
  ) {}

  /* ---- Công ty ---- */

  private business(row: {
    id: bigint;
    name: string;
    slug: string | null;
    address: string;
    phone: string;
    email: string;
    website: string | null;
    tax_code: string | null;
    description: string | null;
    image: string | null;
  }) {
    return {
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      address: row.address,
      phone: row.phone,
      email: row.email,
      website: row.website,
      taxCode: row.tax_code,
      description: row.description,
      image: row.image,
    };
  }

  async listBusinesses(query: Search) {
    const where = query.search
      ? { name: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.businesses.count({ where }),
      this.prisma.businesses.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      items: rows.map((row) => this.business(row)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async businessOptions() {
    const rows = await this.prisma.businesses.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({ id: Number(row.id), name: row.name }));
  }

  async saveBusiness(id: number | null, body: Business) {
    const data = {
      name: body.name,
      slug: body.slug,
      address: body.address,
      phone: body.phone,
      email: body.email,
      website: body.website,
      tax_code: body.taxCode,
      description: body.description,
      image: body.image,
      updated_at: new Date(),
    };
    try {
      if (id === null) {
        const created = await this.prisma.businesses.create({
          data: { ...data, created_at: new Date() },
        });
        return this.business(created);
      }
      const found = await this.prisma.businesses.findUnique({ where: { id: BigInt(id) } });
      if (!found) throw apiError(404, "business_not_found", "Không tìm thấy công ty.");
      return this.business(await this.prisma.businesses.update({ where: { id: found.id }, data }));
    } catch (error) {
      if (isUnique(error)) {
        throw apiError(409, "business_duplicate", "Đường dẫn hoặc mã số thuế đã được dùng.");
      }
      throw error;
    }
  }

  async removeBusiness(id: number) {
    const used = await this.prisma.footer_columns.count({ where: { business_id: BigInt(id) } });
    if (used > 0)
      throw apiError(409, "business_in_use", "Công ty đang được dùng trong chân trang.");
    const done = await this.prisma.businesses.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "business_not_found", "Không tìm thấy công ty.");
    return { id };
  }

  /* ---- Chân trang ---- */

  async listFooters() {
    const rows = await this.prisma.footers.findMany({
      orderBy: { id: "desc" },
      include: { _count: { select: { footer_columns: true } } },
    });
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        isActive: row.is_active,
        columnCount: row._count.footer_columns,
      })),
    };
  }

  async getFooter(id: number) {
    const footer = await this.prisma.footers.findUnique({
      where: { id: BigInt(id) },
      include: {
        footer_columns: {
          orderBy: [{ sort_order: "asc" }, { id: "asc" }],
          include: { social_media: { orderBy: { id: "asc" } } },
        },
      },
    });
    if (!footer) throw apiError(404, "footer_not_found", "Không tìm thấy chân trang.");
    return {
      id: Number(footer.id),
      name: footer.name,
      isActive: footer.is_active,
      titleColor: footer.title_color,
      backgroundColor: footer.background_color,
      baseColor: footer.base_color,
      columns: footer.footer_columns.map((column) => ({
        title: column.title,
        contentType: column.content_type,
        textContent: column.text_content,
        imageContent: column.image_content,
        iframeContent: column.iframe_content,
        googleMap: column.google_map,
        businessId: column.business_id === null ? null : Number(column.business_id),
        menuId: column.menu_id === null ? null : Number(column.menu_id),
        social: column.social_media.map((item) => ({
          platform: item.platform,
          icon: item.icon,
          url: item.url,
        })),
      })),
    };
  }

  async saveFooter(id: number | null, body: Footer) {
    const businessIds = [...new Set(body.columns.map((c) => c.businessId).filter(Boolean))];
    const menuIds = [...new Set(body.columns.map((c) => c.menuId).filter(Boolean))];
    const [businesses, menus] = await Promise.all([
      this.prisma.businesses.count({ where: { id: { in: businessIds.map((v) => BigInt(v!)) } } }),
      this.prisma.menus.count({ where: { id: { in: menuIds.map((v) => BigInt(v!)) } } }),
    ]);
    if (businesses !== businessIds.length) {
      throw apiError(400, "business_not_found", "Có công ty được chọn không tồn tại.");
    }
    if (menus !== menuIds.length) {
      throw apiError(400, "menu_not_found", "Có menu được chọn không tồn tại.");
    }
    for (const column of body.columns) {
      if (column.contentType === "business" && !column.businessId) {
        throw apiError(400, "column_invalid", `Cột "${column.title}" cần chọn công ty.`);
      }
      if (column.contentType === "menu" && !column.menuId) {
        throw apiError(400, "column_invalid", `Cột "${column.title}" cần chọn menu.`);
      }
    }
    const now = new Date();
    const footerId = await this.prisma.$transaction(async (tx) => {
      const data = {
        name: body.name,
        is_active: body.isActive,
        title_color: body.titleColor,
        background_color: body.backgroundColor,
        base_color: body.baseColor,
        updated_at: now,
      };
      let target: bigint;
      if (id === null) {
        target = (await tx.footers.create({ data: { ...data, created_at: now } })).id;
      } else {
        const found = await tx.footers.findUnique({
          where: { id: BigInt(id) },
          select: { id: true },
        });
        if (!found) throw apiError(404, "footer_not_found", "Không tìm thấy chân trang.");
        await tx.footers.update({ where: { id: found.id }, data });
        target = found.id;
      }
      // Chỉ một chân trang được bật: bật cái này thì tắt các cái khác
      if (body.isActive) {
        await tx.footers.updateMany({
          where: { id: { not: target }, is_active: true },
          data: { is_active: false, updated_at: now },
        });
      }
      await tx.footer_columns.deleteMany({ where: { footer_id: target } });
      for (const [index, column] of body.columns.entries()) {
        const row = await tx.footer_columns.create({
          data: {
            footer_id: target,
            title: column.title,
            content_type: column.contentType,
            text_content: column.textContent,
            image_content: column.imageContent,
            iframe_content: column.iframeContent,
            google_map: column.googleMap,
            business_id: column.businessId ? BigInt(column.businessId) : null,
            menu_id: column.menuId ? BigInt(column.menuId) : null,
            sort_order: index,
            created_at: now,
            updated_at: now,
          },
        });
        if (column.contentType === "social_media" && column.social.length > 0) {
          await tx.social_media.createMany({
            data: column.social.map((item) => ({
              footer_column_id: row.id,
              platform: item.platform,
              icon: item.icon,
              url: item.url,
              created_at: now,
              updated_at: now,
            })),
          });
        }
      }
      return target;
    });
    return this.getFooter(Number(footerId));
  }

  async removeFooter(id: number) {
    const done = await this.prisma.footers.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "footer_not_found", "Không tìm thấy chân trang.");
    return { id };
  }

  /** Chân trang đang bật cho website và app, cột công ty và menu đã được dựng sẵn; chưa bật cái nào thì `null` */
  async publicFooter() {
    const active = await this.prisma.footers.findFirst({
      where: { is_active: true },
      select: { id: true },
    });
    if (!active) return null;
    const footer = await this.getFooter(Number(active.id));
    const columns = await Promise.all(
      footer.columns.map(async (column) => {
        const business =
          column.businessId === null
            ? null
            : await this.prisma.businesses.findUnique({ where: { id: BigInt(column.businessId) } });
        const menu =
          column.menuId === null ? null : await this.menus.get(column.menuId).catch(() => null);
        return {
          title: column.title,
          contentType: column.contentType,
          textContent: column.textContent,
          imageContent: column.imageContent,
          iframeContent: column.iframeContent,
          googleMap: column.googleMap,
          social: column.social,
          business: business ? this.business(business) : null,
          menu: menu && menu.isVisible ? { items: menu.items } : null,
        };
      }),
    );
    return {
      name: footer.name,
      titleColor: footer.titleColor,
      backgroundColor: footer.backgroundColor,
      baseColor: footer.baseColor,
      columns,
    };
  }
}
