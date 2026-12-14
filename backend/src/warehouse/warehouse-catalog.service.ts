import { Injectable } from "@nestjs/common";
import { scopedPartnerId } from "../access/court-scope.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";

type Kind = "unit" | "category";

/** Đơn vị tính và nhóm vật tư của kho (như WarehouseUnitResource, WarehouseCategoryResource của 365sport) */
@Injectable()
export class WarehouseCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(kind: Kind) {
    if (kind === "unit") {
      const rows = await this.prisma.warehouse_units.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { warehouse_items: true } } },
      });
      return rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        itemCount: row._count.warehouse_items,
      }));
    }
    const rows = await this.prisma.warehouse_categories.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { warehouse_items: true } } },
    });
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      itemCount: row._count.warehouse_items,
    }));
  }

  async save(kind: Kind, id: number | null, name: string) {
    const now = new Date();
    const table = kind === "unit" ? this.prisma.warehouse_units : this.prisma.warehouse_categories;
    const where = { name: { equals: name, mode: "insensitive" as const } };
    const existing = await (table as typeof this.prisma.warehouse_units).findFirst({
      where: id ? { ...where, NOT: { id: BigInt(id) } } : where,
    });
    if (existing) throw apiError(409, "duplicate_name", "Tên này đã có.");
    if (id === null) {
      const row = await (table as typeof this.prisma.warehouse_units).create({
        data: { name, created_at: now, updated_at: now },
      });
      return { id: Number(row.id), name: row.name, itemCount: 0 };
    }
    const found = await (table as typeof this.prisma.warehouse_units).findUnique({
      where: { id: BigInt(id) },
    });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy.");
    const row = await (table as typeof this.prisma.warehouse_units).update({
      where: { id: BigInt(id) },
      data: { name, updated_at: now },
    });
    return { id: Number(row.id), name: row.name };
  }

  async remove(kind: Kind, id: number) {
    const key = BigInt(id);
    if (kind === "unit") {
      const used = await this.prisma.warehouse_items.count({ where: { warehouse_unit_id: key } });
      if (used > 0) {
        throw apiError(409, "in_use", "Đơn vị tính đang được vật tư sử dụng, không xoá được.");
      }
      await this.prisma.warehouse_units.deleteMany({ where: { id: key } });
    } else {
      const used = await this.prisma.warehouse_items.count({
        where: { warehouse_category_id: key },
      });
      if (used > 0) {
        throw apiError(409, "in_use", "Nhóm đang có vật tư, không xoá được.");
      }
      await this.prisma.warehouse_categories.deleteMany({ where: { id: key } });
    }
    return { ok: true };
  }

  /** Dữ liệu cho ô chọn ở form: đơn vị, nhóm, chi nhánh, nhân viên */
  async options() {
    // Chi nhánh và nhân viên là dữ liệu quản trị chung, không đưa cho đối tác
    const partner = scopedPartnerId() !== null;
    const [units, categories, branches, employees] = await Promise.all([
      this.prisma.warehouse_units.findMany({ orderBy: { name: "asc" } }),
      this.prisma.warehouse_categories.findMany({ orderBy: { name: "asc" } }),
      this.prisma.branches.findMany({
        where: { deleted_at: null, ...(partner && { id: -1n }) },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      this.prisma.employees.findMany({
        ...(partner && { where: { id: -1n } }),
        orderBy: { name: "asc" },
        select: { id: true, name: true },
        take: 500,
      }),
    ]);
    const plain = (rows: { id: bigint; name: string | null }[]) =>
      rows.map((row) => ({ id: Number(row.id), name: row.name ?? "" }));
    return {
      units: plain(units),
      categories: plain(categories),
      branches: plain(branches),
      employees: plain(employees),
    };
  }
}
