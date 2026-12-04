import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { tournamentApi } from "@/services/backend/tournament";

/** Đọc dữ liệu giải đấu công khai: không có giải thì 404 */
export async function loadTournament<T>(
  read: (api: typeof tournamentApi) => Promise<T>,
): Promise<T> {
  try {
    return await read(tournamentApi);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    throw error;
  }
}

/** Token của khách đang đăng nhập, hoặc `null` khi chưa đăng nhập (để hiện nút đăng ký đội) */
export async function customerTokenOrNull() {
  const account = await getAccount();
  return account?.kind === "customer" ? await getBackendAccessToken() : null;
}

/** Đọc dữ liệu giải cho trang admin: 404 → trang 404, 401 → đăng nhập, 403 → không đủ quyền */
export async function loadAdminTournament<T>(
  read: (api: typeof tournamentApi, token: string) => Promise<T>,
): Promise<T> {
  const token = await adminToken();
  try {
    return await read(tournamentApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
