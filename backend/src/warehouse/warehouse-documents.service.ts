import { Injectable } from "@nestjs/common";
import { scopedPartnerId } from "../access/court-scope.js";
import { apiError } from "../common/errors.js";
import { toXlsx } from "../common/excel.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  STOCK_OUT_REASONS,
  type HandoverBody,
  type StockCheckBody,
  type StockInBody,
  type StockOutBody,
} from "./warehouse.schemas.js";

type Db = Prisma.TransactionClient;
type ListQuery = { search?: string; branchId?: number };

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: Prisma.Decimal | number | null) => (value === null ? null : Number(value));
const id = (value: bigint | null) => (value === null ? null : Number(value));

/** Phiếu của đối tác khác coi như không tồn tại */
function assertOwn<T extends { partner_id: string | null }>(
  row: T | null,
  message: string,
): asserts row is T {
  const partnerId = scopedPartnerId();
  if (!row || (partnerId !== null && row.partner_id !== partnerId)) {
    throw apiError(404, "not_found", message);
  }
}

const ITEM = { select: { name: true, sku: true, warehouse_units: { select: { name: true } } } };

/**
 * Phiếu nhập, xuất, kiểm kê kho (như WarehouseStockIn/Out/Check của 365sport). Mọi thay đổi tồn kho nằm trong cùng một
 * transaction với phiếu; sửa hoặc xoá phiếu thì hoàn tác phần tồn đã áp dụng rồi áp lại. Ngày lập phiếu nhập, xuất là lúc lưu; phiếu kiểm kê cho chọn ngày.
 */
@Injectable()
export class WarehouseDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Mã phiếu tăng dần (PN, PX, PK + 6 số), duy nhất toàn hệ thống */
  private async nextCode(db: Db, prefix: string, table: "in" | "out" | "check") {
    const total =
      table === "in"
        ? await db.warehouse_stock_ins.count()
        : table === "out"
          ? await db.warehouse_stock_outs.count()
          : await db.warehouse_stock_checks.count();
    let number = total + 1;
    for (;;) {
      const code = `${prefix}${String(number).padStart(6, "0")}`;
      const taken =
        table === "in"
          ? await db.warehouse_stock_ins.count({ where: { code } })
          : table === "out"
            ? await db.warehouse_stock_outs.count({ where: { code } })
            : await db.warehouse_stock_checks.count({ where: { code } });
      if (!taken) return code;
      number++;
    }
  }

  private async assertItems(db: Db, itemIds: number[]) {
    const unique = [...new Set(itemIds)];
    const partnerId = scopedPartnerId();
    const found = await db.warehouse_items.count({
      where: {
        id: { in: unique.map((value) => BigInt(value)) },
        ...(partnerId !== null && { partner_id: partnerId }),
      },
    });
    if (found !== unique.length) {
      throw apiError(400, "invalid_item", "Có vật tư không còn tồn tại.");
    }
  }

  private async assertBranch(db: Db, branchId: number | null | undefined) {
    if (!branchId) return;
    if (scopedPartnerId() !== null) {
      throw apiError(400, "invalid_branch", "Chi nhánh không áp dụng cho kho của đối tác.");
    }
    if (!(await db.branches.count({ where: { id: BigInt(branchId) } }))) {
      throw apiError(400, "invalid_branch", "Chi nhánh không hợp lệ.");
    }
  }

  private stockAdd(db: Db, itemId: bigint, delta: number) {
    return db.warehouse_items.update({
      where: { id: itemId },
      data: { quantity: { increment: delta }, updated_at: new Date() },
    });
  }

  /** Trừ kho có điều kiện: không bao giờ để tồn âm, kể cả khi hai phiếu cùng lúc */
  private async stockTake(db: Db, itemId: bigint, quantity: number) {
    const done = await db.warehouse_items.updateMany({
      where: { id: itemId, quantity: { gte: quantity } },
      data: { quantity: { decrement: quantity }, updated_at: new Date() },
    });
    if (done.count === 0) {
      const item = await db.warehouse_items.findUnique({
        where: { id: itemId },
        select: { name: true, quantity: true },
      });
      throw apiError(
        409,
        "insufficient_stock",
        `${item?.name ?? "Vật tư"} chỉ còn ${Number(item?.quantity ?? 0)}, không đủ ${quantity}.`,
      );
    }
  }

  private scope(query: ListQuery): { branch_id?: bigint; partner_id?: string } {
    const partnerId = scopedPartnerId();
    return {
      ...(query.branchId ? { branch_id: BigInt(query.branchId) } : {}),
      ...(partnerId !== null ? { partner_id: partnerId } : {}),
    };
  }

  /* ---------- Phiếu nhập ---------- */

  /** Tên tệp theo ngày Việt Nam, vd `phieu-nhap-2026-12-12.xlsx` */
  private fileName(prefix: string) {
    return `${prefix}-${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)}.xlsx`;
  }

  private async pack(
    prefix: string,
    sheet: string,
    columns: { header: string; width?: number; numFmt?: string }[],
    rows: (string | number | null)[][],
  ) {
    const buffer = await toXlsx(sheet, columns, rows);
    return {
      filename: this.fileName(prefix),
      count: rows.length,
      truncated: rows.length >= 300,
      xlsx: buffer.toString("base64"),
    };
  }

  /** Xuất danh sách phiếu nhập (theo bộ lọc, tối đa 300 phiếu mới nhất) ra Excel */
  async exportIns(query: ListQuery) {
    const rows = await this.listIns(query);
    return this.pack(
      "phieu-nhap",
      "Phiếu nhập",
      [
        { header: "Mã phiếu", width: 14 },
        { header: "Ngày nhập", width: 20 },
        { header: "Chi nhánh", width: 24 },
        { header: "Số vật tư", width: 10 },
        { header: "Tổng tiền", width: 16, numFmt: "#,##0" },
        { header: "Người lập", width: 22 },
        { header: "Ghi chú", width: 36 },
      ],
      rows.map((row) => [
        row.code,
        row.receivedAt.slice(0, 16).replace("T", " "),
        row.branchName,
        row.itemCount,
        row.totalAmount,
        row.createdBy,
        row.note,
      ]),
    );
  }

  /** Xuất danh sách phiếu xuất ra Excel */
  async exportOuts(query: ListQuery) {
    const rows = await this.listOuts(query);
    return this.pack(
      "phieu-xuat",
      "Phiếu xuất",
      [
        { header: "Mã phiếu", width: 14 },
        { header: "Ngày xuất", width: 20 },
        { header: "Chi nhánh", width: 24 },
        { header: "Người nhận", width: 22 },
        { header: "Số vật tư", width: 10 },
        { header: "Lý do", width: 28 },
        { header: "Người lập", width: 22 },
        { header: "Ghi chú", width: 36 },
      ],
      rows.map((row) => [
        row.code,
        row.issuedAt.slice(0, 16).replace("T", " "),
        row.branchName,
        row.issuedTo,
        row.itemCount,
        row.reasons,
        row.createdBy,
        row.note,
      ]),
    );
  }

  /** Xuất danh sách phiếu kiểm kê ra Excel */
  async exportChecks(query: ListQuery) {
    const rows = await this.listChecks(query);
    return this.pack(
      "phieu-kiem-ke",
      "Phiếu kiểm kê",
      [
        { header: "Mã phiếu", width: 14 },
        { header: "Ngày kiểm kê", width: 20 },
        { header: "Chi nhánh", width: 24 },
        { header: "Số vật tư", width: 10 },
        { header: "Số vật tư lệch", width: 14 },
        { header: "Đối chiếu ca sau", width: 18 },
        { header: "Người lập", width: 22 },
        { header: "Ghi chú", width: 36 },
      ],
      rows.map((row) => [
        row.code,
        row.checkedAt.slice(0, 16).replace("T", " "),
        row.branchName,
        row.itemCount,
        row.mismatchCount,
        row.handoverStatus === "confirmed"
          ? "Khớp"
          : row.handoverStatus === "discrepancy"
            ? "Lệch"
            : "",
        row.createdBy,
        row.note,
      ]),
    );
  }

  async listIns(query: ListQuery) {
    const rows = await this.prisma.warehouse_stock_ins.findMany({
      where: {
        ...this.scope(query),
        ...(query.search ? { code: { contains: query.search, mode: "insensitive" } } : {}),
      },
      include: {
        branches: { select: { name: true } },
        users: { select: { full_name: true } },
        _count: { select: { warehouse_stock_in_items: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    });
    return rows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      receivedAt: row.received_at.toISOString(),
      branchName: row.branches?.name ?? null,
      totalAmount: Number(row.total_amount),
      itemCount: row._count.warehouse_stock_in_items,
      createdBy: row.users?.full_name ?? null,
      note: row.note,
    }));
  }

  private async inView(db: Db, key: bigint) {
    const row = await db.warehouse_stock_ins.findUnique({
      where: { id: key },
      include: {
        branches: { select: { name: true } },
        users: { select: { full_name: true } },
        warehouse_stock_in_items: { include: { warehouse_items: ITEM }, orderBy: { id: "asc" } },
      },
    });
    assertOwn(row, "Không tìm thấy phiếu nhập.");
    return {
      id: Number(row.id),
      code: row.code,
      receivedAt: row.received_at.toISOString(),
      branchId: id(row.branch_id),
      branchName: row.branches?.name ?? null,
      totalAmount: Number(row.total_amount),
      note: row.note,
      createdBy: row.users?.full_name ?? null,
      items: row.warehouse_stock_in_items.map((line) => ({
        id: Number(line.id),
        itemId: Number(line.warehouse_item_id),
        itemName: line.warehouse_items.name,
        sku: line.warehouse_items.sku,
        unitName: line.warehouse_items.warehouse_units?.name ?? null,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unit_price),
        amount: Number(line.amount),
        note: line.note,
      })),
    };
  }

  getIn(key: number) {
    return this.inView(this.prisma, BigInt(key));
  }

  private async writeIn(db: Db, headerId: bigint, body: StockInBody) {
    let total = 0;
    for (const line of body.items) {
      const amount = round2(line.quantity * line.unitPrice);
      total += amount;
      await db.warehouse_stock_in_items.create({
        data: {
          warehouse_stock_in_id: headerId,
          warehouse_item_id: BigInt(line.itemId),
          quantity: line.quantity,
          unit_price: line.unitPrice,
          amount,
          note: line.note || null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
      await this.stockAdd(db, BigInt(line.itemId), line.quantity);
    }
    await db.warehouse_stock_ins.update({
      where: { id: headerId },
      data: { total_amount: round2(total), updated_at: new Date() },
    });
  }

  private async undoIn(db: Db, headerId: bigint) {
    const lines = await db.warehouse_stock_in_items.findMany({
      where: { warehouse_stock_in_id: headerId },
    });
    for (const line of lines)
      await this.stockTake(db, line.warehouse_item_id, Number(line.quantity));
    await db.warehouse_stock_in_items.deleteMany({ where: { warehouse_stock_in_id: headerId } });
  }

  createIn(body: StockInBody, userId: string) {
    return this.prisma.$transaction(async (db) => {
      await this.assertBranch(db, body.branchId);
      await this.assertItems(
        db,
        body.items.map((line) => line.itemId),
      );
      const now = new Date();
      const header = await db.warehouse_stock_ins.create({
        data: {
          partner_id: scopedPartnerId(),
          code: await this.nextCode(db, "PN", "in"),
          branch_id: body.branchId ? BigInt(body.branchId) : null,
          received_at: now,
          note: body.note || null,
          created_by: userId,
          created_at: now,
          updated_at: now,
        },
      });
      await this.writeIn(db, header.id, body);
      return this.inView(db, header.id);
    });
  }

  updateIn(key: number, body: StockInBody) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_ins.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu nhập.");
      await this.assertBranch(db, body.branchId);
      await this.assertItems(
        db,
        body.items.map((line) => line.itemId),
      );
      await this.undoIn(db, header.id);
      await db.warehouse_stock_ins.update({
        where: { id: header.id },
        data: {
          branch_id: body.branchId ? BigInt(body.branchId) : null,
          note: body.note || null,
        },
      });
      await this.writeIn(db, header.id, body);
      return this.inView(db, header.id);
    });
  }

  removeIn(key: number) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_ins.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu nhập.");
      await this.undoIn(db, header.id);
      await db.warehouse_stock_ins.delete({ where: { id: header.id } });
      return { ok: true };
    });
  }

  /* ---------- Phiếu xuất ---------- */

  async listOuts(query: ListQuery) {
    const rows = await this.prisma.warehouse_stock_outs.findMany({
      where: {
        ...this.scope(query),
        ...(query.search ? { code: { contains: query.search, mode: "insensitive" } } : {}),
      },
      include: {
        branches: { select: { name: true } },
        users: { select: { full_name: true } },
        employees: { select: { name: true } },
        warehouse_stock_out_items: { select: { reason: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    });
    return rows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      issuedAt: row.issued_at.toISOString(),
      branchName: row.branches?.name ?? null,
      issuedTo: row.employees?.name ?? row.issued_to,
      itemCount: row.warehouse_stock_out_items.length,
      reasons: [
        ...new Set(
          row.warehouse_stock_out_items.flatMap((line) =>
            line.reason ? [reasonLabel(line.reason)] : [],
          ),
        ),
      ].join(", "),
      createdBy: row.users?.full_name ?? null,
      note: row.note,
    }));
  }

  private async outView(db: Db, key: bigint) {
    const row = await db.warehouse_stock_outs.findUnique({
      where: { id: key },
      include: {
        branches: { select: { name: true } },
        users: { select: { full_name: true } },
        employees: { select: { name: true } },
        warehouse_stock_out_items: { include: { warehouse_items: ITEM }, orderBy: { id: "asc" } },
      },
    });
    assertOwn(row, "Không tìm thấy phiếu xuất.");
    return {
      id: Number(row.id),
      code: row.code,
      issuedAt: row.issued_at.toISOString(),
      branchId: id(row.branch_id),
      branchName: row.branches?.name ?? null,
      employeeId: id(row.employee_id),
      employeeName: row.employees?.name ?? null,
      issuedTo: row.issued_to,
      note: row.note,
      createdBy: row.users?.full_name ?? null,
      items: row.warehouse_stock_out_items.map((line) => ({
        id: Number(line.id),
        itemId: Number(line.warehouse_item_id),
        itemName: line.warehouse_items.name,
        sku: line.warehouse_items.sku,
        unitName: line.warehouse_items.warehouse_units?.name ?? null,
        reason: line.reason,
        reasonLabel: line.reason ? reasonLabel(line.reason) : null,
        quantity: Number(line.quantity),
        note: line.note,
      })),
    };
  }

  getOut(key: number) {
    return this.outView(this.prisma, BigInt(key));
  }

  private async writeOut(db: Db, headerId: bigint, body: StockOutBody) {
    for (const line of body.items) {
      await this.stockTake(db, BigInt(line.itemId), line.quantity);
      await db.warehouse_stock_out_items.create({
        data: {
          warehouse_stock_out_id: headerId,
          warehouse_item_id: BigInt(line.itemId),
          reason: line.reason ?? null,
          quantity: line.quantity,
          note: line.note || null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }
  }

  private async undoOut(db: Db, headerId: bigint) {
    const lines = await db.warehouse_stock_out_items.findMany({
      where: { warehouse_stock_out_id: headerId },
    });
    for (const line of lines)
      await this.stockAdd(db, line.warehouse_item_id, Number(line.quantity));
    await db.warehouse_stock_out_items.deleteMany({ where: { warehouse_stock_out_id: headerId } });
  }

  private async outHeader(db: Db, body: StockOutBody) {
    await this.assertBranch(db, body.branchId);
    await this.assertItems(
      db,
      body.items.map((line) => line.itemId),
    );
    if (
      body.employeeId &&
      (scopedPartnerId() !== null ||
        !(await db.employees.count({ where: { id: BigInt(body.employeeId) } })))
    ) {
      throw apiError(400, "invalid_employee", "Nhân viên không hợp lệ.");
    }
    return {
      branch_id: body.branchId ? BigInt(body.branchId) : null,
      employee_id: body.employeeId ? BigInt(body.employeeId) : null,
      issued_to: body.issuedTo || null,
      note: body.note || null,
    };
  }

  createOut(body: StockOutBody, userId: string) {
    return this.prisma.$transaction(async (db) => {
      const fields = await this.outHeader(db, body);
      const now = new Date();
      const header = await db.warehouse_stock_outs.create({
        data: {
          ...fields,
          partner_id: scopedPartnerId(),
          code: await this.nextCode(db, "PX", "out"),
          issued_at: now,
          created_by: userId,
          created_at: now,
          updated_at: now,
        },
      });
      await this.writeOut(db, header.id, body);
      return this.outView(db, header.id);
    });
  }

  updateOut(key: number, body: StockOutBody) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_outs.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu xuất.");
      const fields = await this.outHeader(db, body);
      await this.undoOut(db, header.id);
      await db.warehouse_stock_outs.update({
        where: { id: header.id },
        data: { ...fields, updated_at: new Date() },
      });
      await this.writeOut(db, header.id, body);
      return this.outView(db, header.id);
    });
  }

  removeOut(key: number) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_outs.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu xuất.");
      await this.undoOut(db, header.id);
      await db.warehouse_stock_outs.delete({ where: { id: header.id } });
      return { ok: true };
    });
  }

  /* ---------- Phiếu kiểm kê ---------- */

  async listChecks(query: ListQuery) {
    const rows = await this.prisma.warehouse_stock_checks.findMany({
      where: {
        ...this.scope(query),
        ...(query.search ? { code: { contains: query.search, mode: "insensitive" } } : {}),
      },
      include: {
        branches: { select: { name: true } },
        users_warehouse_stock_checks_created_byTousers: { select: { full_name: true } },
        warehouse_stock_check_items: { select: { difference: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    });
    return rows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      checkedAt: row.checked_at.toISOString(),
      branchName: row.branches?.name ?? null,
      itemCount: row.warehouse_stock_check_items.length,
      mismatchCount: row.warehouse_stock_check_items.filter((line) => Number(line.difference) !== 0)
        .length,
      handoverStatus: row.handover_status,
      createdBy: row.users_warehouse_stock_checks_created_byTousers?.full_name ?? null,
      note: row.note,
    }));
  }

  private async checkView(db: Db, key: bigint) {
    const row = await db.warehouse_stock_checks.findUnique({
      where: { id: key },
      include: {
        branches: { select: { name: true } },
        users_warehouse_stock_checks_created_byTousers: { select: { full_name: true } },
        users_warehouse_stock_checks_handover_confirmed_byTousers: { select: { full_name: true } },
        warehouse_stock_check_items: { include: { warehouse_items: ITEM }, orderBy: { id: "asc" } },
      },
    });
    assertOwn(row, "Không tìm thấy phiếu kiểm kê.");
    return {
      id: Number(row.id),
      code: row.code,
      checkedAt: row.checked_at.toISOString(),
      branchId: id(row.branch_id),
      branchName: row.branches?.name ?? null,
      note: row.note,
      createdBy: row.users_warehouse_stock_checks_created_byTousers?.full_name ?? null,
      handoverStatus: row.handover_status,
      handoverConfirmedBy:
        row.users_warehouse_stock_checks_handover_confirmed_byTousers?.full_name ?? null,
      handoverConfirmedAt: row.handover_confirmed_at?.toISOString() ?? null,
      handoverNote: row.handover_note,
      items: row.warehouse_stock_check_items.map((line) => ({
        id: Number(line.id),
        itemId: Number(line.warehouse_item_id),
        itemName: line.warehouse_items.name,
        sku: line.warehouse_items.sku,
        unitName: line.warehouse_items.warehouse_units?.name ?? null,
        systemQuantity: Number(line.system_quantity),
        actualQuantity: Number(line.actual_quantity),
        difference: Number(line.difference),
        handoverQuantity: num(line.handover_quantity),
        handoverDifference: num(line.handover_difference),
        note: line.note,
      })),
    };
  }

  getCheck(key: number) {
    return this.checkView(this.prisma, BigInt(key));
  }

  /** Ghi các dòng kiểm kê rồi chỉnh tồn kho về đúng số đếm; `keep` giữ số hệ thống cũ của vật tư đã có trong phiếu */
  private async writeCheck(
    db: Db,
    headerId: bigint,
    body: StockCheckBody,
    keep: Map<bigint, number>,
  ) {
    const seen = new Set<number>();
    for (const line of body.items) {
      if (seen.has(line.itemId)) {
        throw apiError(400, "duplicate_item", "Mỗi vật tư chỉ kiểm kê một dòng trong phiếu.");
      }
      seen.add(line.itemId);
      const itemId = BigInt(line.itemId);
      const system =
        keep.get(itemId) ??
        Number((await db.warehouse_items.findUniqueOrThrow({ where: { id: itemId } })).quantity);
      const difference = round2(line.actualQuantity - system);
      await db.warehouse_stock_check_items.create({
        data: {
          warehouse_stock_check_id: headerId,
          warehouse_item_id: itemId,
          system_quantity: system,
          actual_quantity: line.actualQuantity,
          difference,
          note: line.note || null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
      if (difference !== 0) await this.stockAdd(db, itemId, difference);
    }
  }

  private async undoCheck(db: Db, headerId: bigint) {
    const lines = await db.warehouse_stock_check_items.findMany({
      where: { warehouse_stock_check_id: headerId },
    });
    for (const line of lines) {
      const diff = Number(line.difference);
      if (diff !== 0) await this.stockAdd(db, line.warehouse_item_id, -diff);
    }
    await db.warehouse_stock_check_items.deleteMany({
      where: { warehouse_stock_check_id: headerId },
    });
    return new Map(lines.map((line) => [line.warehouse_item_id, Number(line.system_quantity)]));
  }

  /** Ngày kiểm kê do người dùng chọn (không ở tương lai), mặc định là lúc lưu */
  private checkedAt(body: StockCheckBody, fallback: Date) {
    if (!body.checkedAt) return fallback;
    const at = new Date(body.checkedAt);
    if (at.getTime() > Date.now() + 5 * 60_000) {
      throw apiError(400, "checked_at_future", "Ngày kiểm kê không được ở tương lai.");
    }
    return at;
  }

  createCheck(body: StockCheckBody, userId: string) {
    return this.prisma.$transaction(async (db) => {
      await this.assertBranch(db, body.branchId);
      await this.assertItems(
        db,
        body.items.map((line) => line.itemId),
      );
      const now = new Date();
      const header = await db.warehouse_stock_checks.create({
        data: {
          partner_id: scopedPartnerId(),
          code: await this.nextCode(db, "PK", "check"),
          branch_id: body.branchId ? BigInt(body.branchId) : null,
          checked_at: this.checkedAt(body, now),
          note: body.note || null,
          created_by: userId,
          created_at: now,
          updated_at: now,
        },
      });
      await this.writeCheck(db, header.id, body, new Map());
      return this.checkView(db, header.id);
    });
  }

  updateCheck(key: number, body: StockCheckBody) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_checks.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu kiểm kê.");
      await this.assertBranch(db, body.branchId);
      await this.assertItems(
        db,
        body.items.map((line) => line.itemId),
      );
      const keep = await this.undoCheck(db, header.id);
      await db.warehouse_stock_checks.update({
        where: { id: header.id },
        data: {
          branch_id: body.branchId ? BigInt(body.branchId) : null,
          ...(body.checkedAt && { checked_at: this.checkedAt(body, header.checked_at) }),
          note: body.note || null,
          // Sửa phiếu thì kết quả bàn giao cũ không còn đúng
          handover_status: null,
          handover_confirmed_by: null,
          handover_confirmed_at: null,
          handover_note: null,
          updated_at: new Date(),
        },
      });
      await this.writeCheck(db, header.id, body, keep);
      return this.checkView(db, header.id);
    });
  }

  removeCheck(key: number) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_checks.findUnique({ where: { id: BigInt(key) } });
      assertOwn(header, "Không tìm thấy phiếu kiểm kê.");
      await this.undoCheck(db, header.id);
      await db.warehouse_stock_checks.delete({ where: { id: header.id } });
      return { ok: true };
    });
  }

  /**
   * Xác nhận bàn giao ca: ca sau đếm lại các vật tư của phiếu. Khớp hết thì "confirmed", có lệch thì "discrepancy";
   * chỉ đối chiếu, không tự chỉnh tồn kho (lệch thật thì lập phiếu kiểm kê mới).
   */
  confirmHandover(key: number, body: HandoverBody, userId: string) {
    return this.prisma.$transaction(async (db) => {
      const header = await db.warehouse_stock_checks.findUnique({
        where: { id: BigInt(key) },
        include: { warehouse_stock_check_items: true },
      });
      assertOwn(header, "Không tìm thấy phiếu kiểm kê.");
      const counted = new Map(body.items.map((line) => [line.lineId, line.handoverQuantity]));
      let mismatch = false;
      for (const line of header.warehouse_stock_check_items) {
        const handover = counted.get(Number(line.id));
        if (handover === undefined) continue;
        const diff = round2(handover - Number(line.actual_quantity));
        if (diff !== 0) mismatch = true;
        await db.warehouse_stock_check_items.update({
          where: { id: line.id },
          data: { handover_quantity: handover, handover_difference: diff, updated_at: new Date() },
        });
      }
      await db.warehouse_stock_checks.update({
        where: { id: header.id },
        data: {
          handover_status: mismatch ? "discrepancy" : "confirmed",
          handover_confirmed_by: userId,
          handover_confirmed_at: new Date(),
          handover_note: body.note || null,
          updated_at: new Date(),
        },
      });
      return this.checkView(db, header.id);
    });
  }

  /** Số liệu tổng quan cho trang kho: số vật tư, sắp hết, tổng giá trị tồn */
  async summary() {
    const partnerId = scopedPartnerId();
    const items = await this.prisma.warehouse_items.findMany({
      where: { is_active: true, ...(partnerId !== null && { partner_id: partnerId }) },
      select: { quantity: true, min_quantity: true, unit_price: true },
    });
    return {
      itemCount: items.length,
      lowStockCount: items.filter(
        (item) =>
          Number(item.min_quantity) > 0 && Number(item.quantity) <= Number(item.min_quantity),
      ).length,
      stockValue: Math.round(
        items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_price ?? 0), 0),
      ),
    };
  }
}

const reasonLabel = (reason: string) =>
  STOCK_OUT_REASONS[reason as keyof typeof STOCK_OUT_REASONS] ?? reason;
