import "server-only";
import { redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { partnerPortalApi } from "@/services/backend/partner-portal";

/**
 * Đọc dữ liệu khu đối tác: chưa đăng nhập tài khoản đối tác thì sang trang đăng nhập; gói dịch vụ hết hạn (402) trả
 * `locked` để trang mời gia hạn.
 */
export async function loadPortal<T>(
  read: (api: typeof partnerPortalApi, token: string) => Promise<T>,
): Promise<{ locked: false; data: T } | { locked: true }> {
  const account = await getAccount();
  const token = account?.kind === "partner" ? await getBackendAccessToken() : null;
  if (!token) redirect(routes.partnerLogin);
  try {
    return { locked: false, data: await read(partnerPortalApi, token) };
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) redirect(routes.partnerLogin);
    if (error instanceof BackendError && error.status === 402) return { locked: true };
    throw error;
  }
}
