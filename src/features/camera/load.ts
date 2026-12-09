import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { cameraApi } from "@/services/backend/camera";

/** Đọc dữ liệu camera cho trang admin: 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadAdminCamera<T>(
  read: (api: typeof cameraApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(cameraApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
