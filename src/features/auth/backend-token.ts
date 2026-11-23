import "server-only";
import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { env } from "@/config/env";
import { backendAuth } from "@/services/backend/auth";

/** Làm mới sớm hơn hạn 1 phút, như callback `jwt` của NextAuth */
const REFRESH_MARGIN_MS = 60_000;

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
  try {
    return (await backendAuth.refresh(token.refreshToken)).accessToken;
  } catch {
    return null;
  }
}
