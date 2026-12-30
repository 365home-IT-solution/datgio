import "server-only";
import { backendAuth } from "@/services/backend/auth";

type RefreshResult = Awaited<ReturnType<typeof backendAuth.refresh>>;

/** Hết hạn một lần làm mới dùng chung, để nhiều lệnh gọi trong cùng phiên không làm mới riêng lẻ */
const SHARED_REFRESH_MS = 20_000;
const refreshing = new Map<string, { at: number; promise: Promise<RefreshResult> }>();

/**
 * Đổi refresh token lấy cặp token mới, dùng chung kết quả cho mọi lệnh gọi cùng refresh token trong 20 giây. Một trang
 * kiểm tra phiên (callback `jwt` của NextAuth) và gọi nhiều API backend (`getBackendAccessToken`); làm mới riêng lẻ sinh
 * hàng chục request `/auth/refresh`, bị backend giới hạn tốc độ (429) thì trang tưởng khách đã đăng xuất. Backend không
 * xoay vòng refresh token nên dùng chung kết quả là an toàn. Lỗi thì không giữ, lần sau thử lại ngay.
 */
export function sharedRefresh(refreshToken: string): Promise<RefreshResult> {
  const now = Date.now();
  const hit = refreshing.get(refreshToken);
  if (hit && now - hit.at < SHARED_REFRESH_MS) return hit.promise;
  if (refreshing.size > 200) {
    for (const [key, value] of refreshing) {
      if (now - value.at >= SHARED_REFRESH_MS) refreshing.delete(key);
    }
  }
  const promise = backendAuth.refresh(refreshToken);
  refreshing.set(refreshToken, { at: now, promise });
  promise.catch(() => {
    if (refreshing.get(refreshToken)?.promise === promise) refreshing.delete(refreshToken);
  });
  return promise;
}
