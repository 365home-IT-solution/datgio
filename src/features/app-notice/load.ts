import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { appNoticeApi } from "@/services/backend/app-notice";

/** Đọc dữ liệu thông báo vào ứng dụng cho trang admin: 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadAdminAppNotice<T>(
  read: (api: typeof appNoticeApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(appNoticeApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
