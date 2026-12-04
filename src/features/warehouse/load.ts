import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { warehouseApi } from "@/services/backend/warehouse";
import type { WarehouseItem } from "@/types/warehouse";

/** Đọc dữ liệu kho cho trang admin: kiểm tra quyền, 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadWarehouse<T>(
  read: (api: typeof warehouseApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(warehouseApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}

/** Id trên URL: số nguyên dương, không thì 404 */
export function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return id;
}

/** Vật tư cho ô chọn của form phiếu: đang dùng, cộng các vật tư đã nằm trong phiếu đang sửa */
export const stockItemOptions = (items: WarehouseItem[], keep: number[] = []) =>
  items
    .filter((item) => item.isActive || keep.includes(item.id))
    .map((item) => ({
      id: item.id,
      name: item.sku ? `${item.name} (${item.sku})` : item.name,
      unitName: item.unitName,
      quantity: item.quantity,
    }));
