"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { warehouseApi } from "@/services/backend/warehouse";
import type {
  StockCheck,
  StockIn,
  StockOut,
  WarehouseItem,
  WarehouseNamed,
} from "@/types/warehouse";

export type WarehouseResult<T> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();

/** Kiểm tra quyền admin, gọi backend, đổi lỗi thành thông báo và tải lại dữ liệu trang */
async function run<T>(call: (token: string) => Promise<T>): Promise<WarehouseResult<T>> {
  const token = await adminToken();
  try {
    const data = await call(token);
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

const qty = z.number().min(0).max(1_000_000_000);
const note = z.string().trim().max(255).nullable();
const longNote = z.string().trim().max(2000).nullable();
const branch = id.nullable();

const itemInput = z.object({
  name: z.string().trim().min(1).max(255),
  sku: z.string().trim().max(100).nullable(),
  branchId: branch,
  categoryId: id.nullable(),
  unitId: id,
  unitPrice: z.number().min(0).max(100_000_000_000).nullable(),
  quantity: qty,
  quantityInUse: qty,
  minQuantity: qty,
  description: z.string().trim().max(2000).nullable(),
  isActive: z.boolean(),
});

const stockInInput = z.object({
  branchId: branch,
  note: longNote,
  items: z
    .array(
      z.object({
        itemId: id,
        quantity: qty,
        unitPrice: z.number().min(0).max(100_000_000_000),
        note,
      }),
    )
    .min(1)
    .max(300),
});

const stockOutInput = z.object({
  branchId: branch,
  employeeId: id.nullable(),
  issuedTo: z.string().trim().max(255).nullable(),
  note: longNote,
  items: z
    .array(
      z.object({
        itemId: id,
        reason: z.enum(["housekeeping", "guest_usage", "damaged", "other"]).nullable(),
        quantity: qty,
        note,
      }),
    )
    .min(1)
    .max(300),
});

const stockCheckInput = z.object({
  branchId: branch,
  checkedAt: z.string().datetime({ offset: true }).nullable().optional(),
  note: longNote,
  items: z
    .array(z.object({ itemId: id, actualQuantity: qty, note }))
    .min(1)
    .max(500),
});

const handoverInput = z.object({
  note: longNote,
  items: z
    .array(z.object({ lineId: id, handoverQuantity: qty }))
    .min(1)
    .max(500),
});

/** Thêm (`id` null) hoặc sửa đơn vị tính, nhóm vật tư */
export async function saveCatalog(
  kind: "units" | "categories",
  catalogId: number | null,
  name: string,
): Promise<WarehouseResult<WarehouseNamed>> {
  const parsed = z.string().trim().min(1).max(150).safeParse(name);
  if (!parsed.success || (catalogId !== null && !id.safeParse(catalogId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.saveCatalog(token, kind, catalogId, parsed.data));
}

export async function removeCatalog(
  kind: "units" | "categories",
  catalogId: number,
): Promise<WarehouseResult<{ ok: true }>> {
  if (!id.safeParse(catalogId).success) return { ok: false, message: INVALID };
  return run((token) => warehouseApi.removeCatalog(token, kind, catalogId));
}

export async function saveWarehouseItem(
  itemId: number | null,
  input: unknown,
): Promise<WarehouseResult<WarehouseItem>> {
  const body = itemInput.safeParse(input);
  if (!body.success || (itemId !== null && !id.safeParse(itemId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.saveItem(token, itemId, body.data));
}

export async function removeWarehouseItem(itemId: number): Promise<WarehouseResult<{ ok: true }>> {
  if (!id.safeParse(itemId).success) return { ok: false, message: INVALID };
  return run((token) => warehouseApi.removeItem(token, itemId));
}

export async function saveStockIn(
  docId: number | null,
  input: unknown,
): Promise<WarehouseResult<StockIn>> {
  const body = stockInInput.safeParse(input);
  if (!body.success || (docId !== null && !id.safeParse(docId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.saveStockIn(token, docId, body.data));
}

export async function removeStockIn(docId: number): Promise<WarehouseResult<{ ok: true }>> {
  if (!id.safeParse(docId).success) return { ok: false, message: INVALID };
  return run((token) => warehouseApi.removeStockIn(token, docId));
}

export async function saveStockOut(
  docId: number | null,
  input: unknown,
): Promise<WarehouseResult<StockOut>> {
  const body = stockOutInput.safeParse(input);
  if (!body.success || (docId !== null && !id.safeParse(docId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.saveStockOut(token, docId, body.data));
}

export async function removeStockOut(docId: number): Promise<WarehouseResult<{ ok: true }>> {
  if (!id.safeParse(docId).success) return { ok: false, message: INVALID };
  return run((token) => warehouseApi.removeStockOut(token, docId));
}

export async function saveStockCheck(
  docId: number | null,
  input: unknown,
): Promise<WarehouseResult<StockCheck>> {
  const body = stockCheckInput.safeParse(input);
  if (!body.success || (docId !== null && !id.safeParse(docId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.saveStockCheck(token, docId, body.data));
}

export async function removeStockCheck(docId: number): Promise<WarehouseResult<{ ok: true }>> {
  if (!id.safeParse(docId).success) return { ok: false, message: INVALID };
  return run((token) => warehouseApi.removeStockCheck(token, docId));
}

/** Ca sau đếm lại các vật tư của phiếu kiểm kê để xác nhận bàn giao */
export async function confirmHandover(
  docId: number,
  input: unknown,
): Promise<WarehouseResult<StockCheck>> {
  const body = handoverInput.safeParse(input);
  if (!body.success || !id.safeParse(docId).success) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => warehouseApi.handover(token, docId, body.data));
}
