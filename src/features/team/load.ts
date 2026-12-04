import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { teamApi } from "@/services/backend/team";

/** Đọc dữ liệu đội nhóm cho trang của khách: chưa đăng nhập thì sang đăng nhập, không có nhóm thì 404 */
export async function loadTeam<T>(
  read: (api: typeof teamApi, token: string) => Promise<T>,
): Promise<T> {
  const account = await getAccount();
  if (account?.kind !== "customer") redirect(routes.login);
  const token = await getBackendAccessToken();
  if (!token) redirect(routes.login);
  try {
    return await read(teamApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.login);
    throw error;
  }
}

/** Đọc dữ liệu nhóm cho trang admin: 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadAdminTeam<T>(
  read: (api: typeof teamApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(teamApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
