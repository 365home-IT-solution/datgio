import "server-only";
import { notFound, redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount, requireAdmin } from "@/features/auth/session";
import { adminApi } from "@/services/backend/admin";
import { BackendError } from "@/services/backend/client";

type AdminApi = typeof adminApi;

/** Access token backend của admin đang đăng nhập; hết phiên thì về trang đăng nhập */
export async function adminToken(): Promise<string> {
  await requireAdmin();
  const token = await getBackendAccessToken();
  if (!token) redirect(routes.adminLogin);
  return token;
}

/**
 * Trang chỉ dành cho admin hệ thống (backend từ chối đối tác khi lưu): đối tác sang trang "không có quyền".
 * Dùng cho trang không đọc dữ liệu bị chặn nên `loadAdmin` không tự chuyển (form tạo mới, danh mục dùng chung...).
 */
export async function requirePlatformAdmin() {
  const admin = await requireAdmin();
  if (admin.kind === "partner") redirect(routes.adminForbidden);
  return admin;
}

/** Cho Route Handler: token của admin, `null` nếu chưa đăng nhập / không phải admin (trả 401, không chuyển trang) */
export async function adminTokenOrNull(): Promise<string | null> {
  const account = await getAccount();
  if (account?.kind !== "admin") return null;
  return getBackendAccessToken();
}

/** Như `adminTokenOrNull` nhưng nhận cả chủ sân và nhân viên đối tác (chỉ dùng cho route chỉ-đọc backend đã giới hạn theo sân) */
export async function staffTokenOrNull(): Promise<string | null> {
  const account = await getAccount();
  if (account?.kind !== "admin" && account?.kind !== "partner") return null;
  return getBackendAccessToken();
}

/**
 * Đọc dữ liệu cho trang admin (Server Component): kiểm tra quyền, gọi API quản trị của backend.
 * Không tìm thấy (404) → trang 404; hết phiên (401) → đăng nhập lại.
 */
/**
 * Đọc một khối phụ của trang mà vai trò hiện tại có thể không được xem: không có quyền (403) hoặc không có (404) thì trả
 * `null` để ẩn khối, không chuyển sang trang "không có quyền" như `loadAdmin`.
 */
export async function loadAdminOptional<T>(read: (api: AdminApi, token: string) => Promise<T>) {
  const token = await adminToken();
  try {
    return await read(adminApi, token);
  } catch (error) {
    if (error instanceof BackendError && (error.status === 403 || error.status === 404)) {
      return null;
    }
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    throw error;
  }
}

export async function loadAdmin<T>(read: (api: AdminApi, token: string) => Promise<T>) {
  const token = await adminToken();
  try {
    return await read(adminApi, token);
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.adminLogin);
    // Vai trò không có quyền với mô-đun này
    if (error instanceof BackendError && error.status === 403) redirect(routes.adminForbidden);
    throw error;
  }
}
