import "server-only";
import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { env } from "@/config/env";
import { backendAuth } from "@/services/backend/auth";

/** Làm mới sớm hơn hạn 1 phút, như callback `jwt` của NextAuth */
const REFRESH_MARGIN_MS = 60_000;

/** Hết hạn một lần làm mới dùng chung, để nhiều lệnh gọi backend của cùng phiên không làm mới riêng lẻ */
const SHARED_REFRESH_MS = 20_000;
const refreshing = new Map<string, { at: number; promise: Promise<string | null> }>();

/**
 * Một trang gọi nhiều API backend, mỗi API đều cần access token. Gom các lần làm mới cùng một refresh token
 * thành một request (backend giới hạn tốc độ `/auth/refresh`, bị 429 thì trang tưởng khách đã đăng xuất).
 */
function refreshAccessToken(refreshToken: string): Promise<string | null> {
  const now = Date.now();
  const hit = refreshing.get(refreshToken);
  if (hit && now - hit.at < SHARED_REFRESH_MS) return hit.promise;
  if (refreshing.size > 200) {
    for (const [key, value] of refreshing) {
      if (now - value.at >= SHARED_REFRESH_MS) refreshing.delete(key);
    }
  }
  const promise = backendAuth
    .refresh(refreshToken)
    .then((result) => result.accessToken)
    .catch(() => null);
  refreshing.set(refreshToken, { at: now, promise });
  // Lỗi thì không giữ kết quả, lần sau thử lại ngay
  void promise.then((value) => {
    if (value === null && refreshing.get(refreshToken)?.promise === promise) {
      refreshing.delete(refreshToken);
    }
  });
  return promise;
}

/**
 * Access token backend của người đang đăng nhập, đọc từ cookie phiên NextAuth (chỉ ở server, không bao
 * giờ gửi cho trình duyệt). Sắp hết hạn thì đổi refresh token lấy token mới cho request này; cookie
 * được cập nhật ở lần trình duyệt đọc phiên kế tiếp (`/api/auth/session`). `null` nếu chưa đăng nhập.
 */
export async function getBackendAccessToken(): Promise<string | null> {
  await connection();
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const token = await getToken({
    req: {
      cookies: Object.fromEntries(cookieStore.getAll().map((c) => [c.name, c.value])),
      headers: Object.fromEntries(headerList),
    } as Parameters<typeof getToken>[0]["req"],
    secret: env.authSecret,
  });
  if (!token?.accessToken) return null;
  if ((token.accessTokenExpiresAt ?? 0) - REFRESH_MARGIN_MS > Date.now()) return token.accessToken;
  if (!token.refreshToken) return null;
  return refreshAccessToken(token.refreshToken);
}
