import { Injectable } from "@nestjs/common";
import { scopedPartnerId } from "../access/court-scope.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import QRCode from "qrcode";
import { toXlsx } from "../common/excel.js";
import type { ItemBody } from "./warehouse.schemas.js";

const INCLUDE = {
  warehouse_categories: { select: { name: true } },
  warehouse_units: { select: { name: true } },
  branches: { select: { name: true } },
} satisfies Prisma.warehouse_itemsInclude;

type Row = Prisma.warehouse_itemsGetPayload<{ include: typeof INCLUDE }>;

const round2 = (value: number) => Math.round(value * 100) / 100;

const view = (row: Row) => {
  const quantity = Number(row.quantity);
  const inUse = Number(row.quantity_in_use);
  const min = Number(row.min_quantity);
  return {
    id: Number(row.id),
    sku: row.sku,
    name: row.name,
    branchId: row.branch_id === null ? null : Number(row.branch_id),
    branchName: row.branches?.name ?? null,
    categoryId: row.warehouse_category_id === null ? null : Number(row.warehouse_category_id),
    categoryName: row.warehouse_categories?.name ?? null,
    unitId: row.warehouse_unit_id === null ? null : Number(row.warehouse_unit_id),
    unitName: row.warehouse_units?.name ?? null,
    quantity,
    quantityInUse: inUse,
    quantityReserve: round2(quantity - inUse),
    minQuantity: min,
    unitPrice: row.unit_price === null ? null : Number(row.unit_price),
    description: row.description,
    isActive: row.is_active,
    lowStock: min > 0 && quantity <= min,
  };
};

/**
 * Vật tư trong kho (như WarehouseItemResource của 365sport). Tồn kho đổi qua phiếu nhập, xuất, kiểm kê; sửa tay số tồn
 * thì ghi một dòng vào `warehouse_item_adjustments` (ai sửa, từ bao nhiêu thành bao nhiêu) để không che được gian lận.
 */
@Injectable()
export class WarehouseItemsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: { search?: string; categoryId?: number; lowStock?: string }) {
    const partnerId = scopedPartnerId();
    const rows = await this.prisma.warehouse_items.findMany({
      where: {
        ...(partnerId !== null && { partner_id: partnerId }),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { sku: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(query.categoryId ? { warehouse_category_id: BigInt(query.categoryId) } : {}),
      },
      include: INCLUDE,
      orderBy: { name: "asc" },
      take: 1000,
    });
    const items = rows.map(view);
    return query.lowStock ? items.filter((item) => item.lowStock) : items;
  }

  /** Xuất danh sách vật tư theo bộ lọc ra Excel: tồn, đang sử dụng, khả dụng và giá trị tồn */
  async exportXlsx(query: { search?: string; categoryId?: number; lowStock?: string }) {
    const items = await this.list(query);
    const buffer = await toXlsx(
      "Vật tư",
      [
        { header: "Mã (SKU)", width: 14 },
        { header: "Tên vật tư", width: 32 },
        { header: "Nhóm", width: 20 },
        { header: "Đơn vị", width: 10 },
        { header: "Chi nhánh", width: 24 },
        { header: "Tồn kho", width: 12, numFmt: "#,##0.##" },
        { header: "Đang sử dụng", width: 14, numFmt: "#,##0.##" },
        { header: "Khả dụng", width: 12, numFmt: "#,##0.##" },
        { header: "Tồn tối thiểu", width: 14, numFmt: "#,##0.##" },
        { header: "Đơn giá", width: 14, numFmt: "#,##0" },
        { header: "Giá trị tồn", width: 16, numFmt: "#,##0" },
        { header: "Sắp hết", width: 10 },
        { header: "Trạng thái", width: 14 },
      ],
      items.map((item) => [
        item.sku,
        item.name,
        item.categoryName,
        item.unitName,
        item.branchName,
        item.quantity,
        item.quantityInUse,
        item.quantityReserve,
        item.minQuantity,
        item.unitPrice,
        Math.round(item.quantity * (item.unitPrice ?? 0)),
        item.lowStock ? "Có" : "",
        item.isActive ? "Đang dùng" : "Ngừng",
      ]),
    );
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    return {
      filename: `vat-tu-${today}.xlsx`,
      count: items.length,
      truncated: items.length >= 1000,
      xlsx: buffer.toString("base64"),
    };
  }

  /** Mã QR (PNG base64) chứa đúng SKU của vật tư để dán nhãn; quét để tra cứu vật tư (như `qr` của 365sport) */
  async qr(id: number) {
    const item = await this.get(id);
    if (!item.sku) {
      throw apiError(422, "no_sku", "Vật tư chưa có mã SKU để tạo mã QR.");
    }
    const png = await QRCode.toBuffer(item.sku, { type: "png", width: 480, margin: 2 });
    return { id: item.id, sku: item.sku, name: item.name, png: png.toString("base64") };
  }

  async get(id: number) {
    const row = await this.prisma.warehouse_items.findUnique({
      where: { id: BigInt(id) },
      include: INCLUDE,
    });
    const partnerId = scopedPartnerId();
    if (!row || (partnerId !== null && row.partner_id !== partnerId)) {
      throw apiError(404, "not_found", "Không tìm thấy vật tư.");
    }
    return view(row);
  }

  private async assertRefs(body: ItemBody, id: number | null) {
    const [unit, category, branch] = await Promise.all([
      this.prisma.warehouse_units.count({ where: { id: BigInt(body.unitId) } }),
      body.categoryId
        ? this.prisma.warehouse_categories.count({ where: { id: BigInt(body.categoryId) } })
        : 1,
      body.branchId ? this.prisma.branches.count({ where: { id: BigInt(body.branchId) } }) : 1,
    ]);
    if (body.branchId && scopedPartnerId() !== null) {
      throw apiError(400, "invalid_branch", "Chi nhánh không áp dụng cho kho của đối tác.");
    }
    if (!unit) throw apiError(400, "invalid_unit", "Đơn vị tính không hợp lệ.");
    if (!category) throw apiError(400, "invalid_category", "Nhóm vật tư không hợp lệ.");
    if (!branch) throw apiError(400, "invalid_branch", "Chi nhánh không hợp lệ.");
    if (body.sku) {
      const dup = await this.prisma.warehouse_items.findFirst({
        where: {
          sku: { equals: body.sku, mode: "insensitive" },
          // Mã SKU chỉ phải duy nhất trong kho của cùng đối tác
          partner_id: scopedPartnerId(),
          ...(id ? { NOT: { id: BigInt(id) } } : {}),
        },
        select: { id: true },
      });
      if (dup) throw apiError(409, "duplicate_sku", "Mã vật tư (SKU) này đã có.");
    }
  }

  async save(id: number | null, body: ItemBody, userId: string) {
    await this.assertRefs(body, id);
    const now = new Date();
    const data = {
      sku: body.sku || null,
      name: body.name,
      branch_id: body.branchId ? BigInt(body.branchId) : null,
      warehouse_category_id: body.categoryId ? BigInt(body.categoryId) : null,
      warehouse_unit_id: BigInt(body.unitId),
      unit_price: body.unitPrice ?? null,
      quantity_in_use: body.quantityInUse,
      min_quantity: body.minQuantity,
      description: body.description || null,
      is_active: body.isActive,
      updated_at: now,
    };
    if (id === null) {
      const row = await this.prisma.warehouse_items.create({
        data: { ...data, partner_id: scopedPartnerId(), quantity: body.quantity, created_at: now },
        include: INCLUDE,
      });
      return view(row);
    }
    return this.prisma.$transaction(async (db) => {
      const current = await db.warehouse_items.findUnique({ where: { id: BigInt(id) } });
      const partnerId = scopedPartnerId();
      if (!current || (partnerId !== null && current.partner_id !== partnerId)) {
        throw apiError(404, "not_found", "Không tìm thấy vật tư.");
      }
      const before = Number(current.quantity);
      const row = await db.warehouse_items.update({
        where: { id: BigInt(id) },
        data: { ...data, quantity: body.quantity },
        include: INCLUDE,
      });
      if (round2(body.quantity) !== round2(before)) {
        await db.warehouse_item_adjustments.create({
          data: {
            partner_id: current.partner_id,
            warehouse_item_id: current.id,
            old_quantity: before,
            new_quantity: body.quantity,
            difference: round2(body.quantity - before),
            created_by: userId,
          },
        });
      }
      return view(row);
    });
  }

  async remove(id: number) {
    await this.get(id);
    const key = BigInt(id);
    const [ins, outs, checks, returns] = await Promise.all([
      this.prisma.warehouse_stock_in_items.count({ where: { warehouse_item_id: key } }),
      this.prisma.warehouse_stock_out_items.count({ where: { warehouse_item_id: key } }),
      this.prisma.warehouse_stock_check_items.count({ where: { warehouse_item_id: key } }),
      this.prisma.warehouse_stock_return_items.count({ where: { warehouse_item_id: key } }),
    ]);
    if (ins + outs + checks + returns > 0) {
      throw apiError(
        409,
        "in_use",
        "Vật tư đã có phiếu nhập, xuất hoặc kiểm kê, không xoá được. Hãy tắt trạng thái sử dụng.",
      );
    }
    await this.prisma.warehouse_item_adjustments.deleteMany({ where: { warehouse_item_id: key } });
    await this.prisma.warehouse_items.deleteMany({ where: { id: key } });
    return { ok: true };
  }

  /**
   * Lịch sử biến động của một vật tư: nhập, xuất, kiểm kê và sửa tay gộp một sổ, mới nhất trước, kèm tồn sau mỗi lần
   * (như view `warehouse_stock_movements` của 365sport: tồn hiện tại trừ tổng các biến động mới hơn).
   */
  async movements(id: number) {
    await this.get(id);
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        type: string;
        document_code: string;
        quantity_change: number;
        occurred_at: Date;
        note: string | null;
        created_by_name: string | null;
        balance_after: number;
      }[]
    >`
      WITH m AS (
        SELECT 'in-' || i.id AS id, 'in' AS type, s.code AS document_code, i.quantity AS qty,
               s.received_at AS occurred_at, i.note, s.created_by AS created_by, i.created_at AS entry_at
        FROM warehouse_stock_in_items i JOIN warehouse_stock_ins s ON s.id = i.warehouse_stock_in_id
        WHERE i.warehouse_item_id = ${BigInt(id)}
        UNION ALL
        SELECT 'out-' || o.id, 'out', s.code, -o.quantity, s.issued_at, o.note, s.created_by, o.created_at
        FROM warehouse_stock_out_items o JOIN warehouse_stock_outs s ON s.id = o.warehouse_stock_out_id
        WHERE o.warehouse_item_id = ${BigInt(id)}
        UNION ALL
        SELECT 'check-' || c.id, 'check', s.code, c.difference, s.checked_at, c.note, s.created_by, c.created_at
        FROM warehouse_stock_check_items c JOIN warehouse_stock_checks s ON s.id = c.warehouse_stock_check_id
        WHERE c.warehouse_item_id = ${BigInt(id)}
        UNION ALL
        SELECT 'adj-' || a.id, 'adjustment', 'DC' || LPAD(a.id::text, 6, '0'), a.difference, a.created_at,
               a.note, a.created_by, a.created_at
        FROM warehouse_item_adjustments a
        WHERE a.warehouse_item_id = ${BigInt(id)}
      )
      SELECT m.id, m.type, m.document_code, m.qty::float8 AS quantity_change, m.occurred_at, m.note,
             u.full_name AS created_by_name,
             (it.quantity - COALESCE(SUM(m.qty) OVER (
                ORDER BY m.occurred_at DESC, m.entry_at DESC, m.id DESC
                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))::float8 AS balance_after
      FROM m
      JOIN warehouse_items it ON it.id = ${BigInt(id)}
      LEFT JOIN users u ON u.id = m.created_by
      ORDER BY m.occurred_at DESC, m.entry_at DESC, m.id DESC
      LIMIT 200`;
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      documentCode: row.document_code,
      quantityChange: Number(row.quantity_change),
      balanceAfter: Number(row.balance_after),
      occurredAt: row.occurred_at.toISOString(),
      note: row.note,
      createdBy: row.created_by_name,
    }));
  }
}
