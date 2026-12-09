import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { MenuItemInput, menuBody, searchQuery } from "./cms.schemas.js";

type Node = {
  id: number;
  title: string;
  url: string | null;
  target: string;
  pageId: number | null;
  children: Node[];
};

const MAX_DEPTH = 3;

/** Menu điều hướng (như module Menu của 365sport): menu có nhiều vị trí hiển thị và cây mục tối đa 3 tầng */
@Injectable()
export class CmsMenusService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: z.infer<typeof searchQuery>) {
    const where = query.search
      ? { name: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.menus.count({ where }),
      this.prisma.menus.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { menu_locations: true, _count: { select: { menu_items: true } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        isVisible: row.is_visible,
        locations: row.menu_locations.map((item) => item.location).sort(),
        itemCount: row._count.menu_items,
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private tree(
    rows: {
      id: bigint;
      parent_id: bigint | null;
      title: string;
      url: string | null;
      target: string;
      page_id: bigint | null;
    }[],
  ): Node[] {
    const byParent = new Map<string, typeof rows>();
    for (const row of rows) {
      const key = String(row.parent_id ?? "root");
      byParent.set(key, [...(byParent.get(key) ?? []), row]);
    }
    const build = (parent: string): Node[] =>
      (byParent.get(parent) ?? []).map((row) => ({
        id: Number(row.id),
        title: row.title,
        url: row.url,
        target: row.target,
        pageId: row.page_id === null ? null : Number(row.page_id),
        children: build(String(row.id)),
      }));
    return build("root");
  }

  async get(id: number) {
    const menu = await this.prisma.menus.findUnique({
      where: { id: BigInt(id) },
      include: {
        menu_locations: true,
        menu_items: { orderBy: [{ sort_order: "asc" }, { id: "asc" }] },
      },
    });
    if (!menu) throw apiError(404, "menu_not_found", "Không tìm thấy menu.");
    return {
      id: Number(menu.id),
      name: menu.name,
      isVisible: menu.is_visible,
      locations: menu.menu_locations.map((item) => item.location).sort(),
      items: this.tree(menu.menu_items),
    };
  }

  /** Mỗi vị trí chỉ gắn một menu: gắn vị trí đã có sang menu này thì gỡ khỏi menu cũ */
  private async place(
    tx: Pick<PrismaService, "menu_locations">,
    menuId: bigint,
    locations: string[],
  ) {
    const unique = [...new Set(locations)];
    await tx.menu_locations.deleteMany({ where: { menu_id: menuId } });
    if (unique.length === 0) return;
    await tx.menu_locations.deleteMany({ where: { location: { in: unique } } });
    const now = new Date();
    await tx.menu_locations.createMany({
      data: unique.map((location) => ({
        menu_id: menuId,
        location,
        created_at: now,
        updated_at: now,
      })),
    });
  }

  async save(id: number | null, body: z.infer<typeof menuBody>) {
    const now = new Date();
    const menuId = await this.prisma.$transaction(async (tx) => {
      let target: bigint;
      if (id === null) {
        const created = await tx.menus.create({
          data: { name: body.name, is_visible: body.isVisible, created_at: now, updated_at: now },
        });
        target = created.id;
      } else {
        const found = await tx.menus.findUnique({
          where: { id: BigInt(id) },
          select: { id: true },
        });
        if (!found) throw apiError(404, "menu_not_found", "Không tìm thấy menu.");
        await tx.menus.update({
          where: { id: found.id },
          data: { name: body.name, is_visible: body.isVisible, updated_at: now },
        });
        target = found.id;
      }
      await this.place(tx, target, body.locations);
      return target;
    });
    return this.get(Number(menuId));
  }

  async remove(id: number) {
    const menu = await this.prisma.menus.findUnique({
      where: { id: BigInt(id) },
      include: { menu_locations: true },
    });
    if (!menu) throw apiError(404, "menu_not_found", "Không tìm thấy menu.");
    if (menu.menu_locations.length > 0) {
      throw apiError(
        409,
        "menu_in_use",
        "Menu đang gắn vào vị trí hiển thị. Gỡ vị trí trước khi xoá.",
      );
    }
    const footers = await this.prisma.footer_columns.count({ where: { menu_id: menu.id } });
    if (footers > 0) throw apiError(409, "menu_in_use", "Menu đang được dùng trong chân trang.");
    await this.prisma.$transaction([
      this.prisma.menu_items.deleteMany({ where: { menu_id: menu.id, parent_id: { not: null } } }),
      this.prisma.menu_items.deleteMany({ where: { menu_id: menu.id } }),
      this.prisma.menus.delete({ where: { id: menu.id } }),
    ]);
    return { id };
  }

  /** Lưu lại toàn bộ cây mục (thay hết mục cũ) để thứ tự và cấp cha con luôn khớp với màn hình sửa */
  async saveItems(id: number, items: MenuItemInput[]) {
    const menu = await this.prisma.menus.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!menu) throw apiError(404, "menu_not_found", "Không tìm thấy menu.");
    const pageIds = new Set<number>();
    let count = 0;
    const scan = (list: MenuItemInput[], depth: number) => {
      if (list.length > 0 && depth > MAX_DEPTH)
        throw apiError(400, "menu_too_deep", `Menu chỉ có tối đa ${MAX_DEPTH} tầng.`);
      for (const item of list) {
        count += 1;
        if (item.pageId) pageIds.add(item.pageId);
        scan(item.children ?? [], depth + 1);
      }
    };
    scan(items, 1);
    if (count > 200) throw apiError(400, "menu_too_big", "Menu tối đa 200 mục.");
    if (pageIds.size > 0) {
      const found = await this.prisma.pages.count({
        where: { id: { in: [...pageIds].map(BigInt) } },
      });
      if (found !== pageIds.size)
        throw apiError(400, "page_not_found", "Có trang được liên kết không tồn tại.");
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Xoá mục con trước để không vướng khoá ngoại parent_id
      await tx.menu_items.deleteMany({ where: { menu_id: menu.id, parent_id: { not: null } } });
      await tx.menu_items.deleteMany({ where: { menu_id: menu.id } });
      const insert = async (list: MenuItemInput[], parent: bigint | null) => {
        for (const [index, item] of list.entries()) {
          const row = await tx.menu_items.create({
            data: {
              menu_id: menu.id,
              parent_id: parent,
              title: item.title,
              url: item.url ?? null,
              target: item.target,
              page_id: item.pageId ? BigInt(item.pageId) : null,
              sort_order: index,
              created_at: now,
              updated_at: now,
            },
          });
          await insert(item.children ?? [], row.id);
        }
      };
      await insert(items, null);
    });
    return this.get(id);
  }

  /** Menu công khai theo vị trí; menu đang ẩn coi như không có */
  async publicMenu(location: string) {
    const link = await this.prisma.menu_locations.findFirst({
      where: { location, menus: { is_visible: true } },
      include: {
        menus: { include: { menu_items: { orderBy: [{ sort_order: "asc" }, { id: "asc" }] } } },
      },
    });
    if (!link) throw apiError(404, "menu_not_found", "Không tìm thấy menu.");
    const strip = (nodes: Node[]): unknown[] =>
      nodes.map((node) => ({
        title: node.title,
        url: node.url,
        target: node.target,
        children: strip(node.children),
      }));
    return { name: link.menus.name, items: strip(this.tree(link.menus.menu_items)) };
  }
}
