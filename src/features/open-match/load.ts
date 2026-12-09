import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { openMatchApi } from "@/services/backend/open-match";

/**
 * Đọc dữ liệu "Tìm bạn chơi" cho trang của khách: chưa đăng nhập thì sang trang đăng nhập, tính năng tắt hoặc không
 * có kèo thì 404 (backend trả 404 `feature_disabled` khi `FEATURE_OPEN_MATCH` tắt).
 */
export async function loadOpenMatch<T>(
  read: (api: typeof openMatchApi, token: string, customerId: string) => Promise<T>,
): Promise<T> {
  const account = await getAccount();
  if (account?.kind !== "customer") redirect(routes.login);
  const token = await getBackendAccessToken();
  if (!token) redirect(routes.login);
  try {
    return await read(openMatchApi, token, account.id);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.login);
    throw error;
  }
}

/** Tính năng đang bật hay tắt (false khi tắt hoặc lỗi), để quyết định có hiện nút mở kèo ở tài khoản */
export async function openMatchEnabled(token: string): Promise<boolean> {
  try {
    return (await openMatchApi.status(token)).enabled;
  } catch {
    return false;
  }
}

/** Đọc dữ liệu "Tìm bạn chơi" cho trang admin: 404 (kể cả tính năng tắt) → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadAdminOpenMatch<T>(
  read: (api: typeof openMatchApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(openMatchApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
