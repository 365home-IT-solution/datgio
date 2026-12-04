import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken, loadAdmin } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { coachApi } from "@/services/backend/coach";

/** Đọc dữ liệu HLV cho trang admin: 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadCoaches<T>(
  read: (api: typeof coachApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(coachApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}

/** Chi nhánh cho ô chọn của form HLV */
export async function loadCoachCourts() {
  const list = await loadAdmin((api, token) => api.courts(token, { limit: 100 }));
  return list.items.map((court) => ({ id: court.id, name: court.name }));
}
