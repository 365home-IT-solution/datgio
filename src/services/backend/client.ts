import "server-only";
import { env } from "@/config/env";

/** Lỗi từ backend: `code` ổn định để xử lý, `message` tiếng Việt hiện cho người dùng */
export class BackendError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BackendError";
  }
}

const UNREACHABLE = "Không kết nối được máy chủ datgio.vn. Vui lòng thử lại sau.";

type BackendRequest = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Access token của người dùng (`Authorization: Bearer`) */
  accessToken?: string;
  /**
   * `X-Forwarded-For` của request gốc: backend giới hạn số lần thử theo IP người dùng, không theo IP
   * server Next.js (backend tin proxy theo `TRUST_PROXY`).
   */
  forwardedFor?: string | null;
};

/**
 * Gọi API backend NestJS (chỉ từ server). Lỗi HTTP hoặc mất kết nối đều ném `BackendError`.
 * Không cache: dữ liệu đăng nhập / tài khoản luôn phải mới.
 */
export async function backendFetch<T>(
  path: string,
  // Không nói rõ thì đọc (GET) khi không có nội dung gửi đi, ghi (POST) khi có: quên `method` ở lệnh đọc từng biến thành POST
  // và backend trả 400/404 (trang Mẫu giá, Nhật ký đổi giá); thao tác ghi không kèm nội dung phải khai `method: "POST"`
  {
    body,
    method = body === undefined ? "GET" : "POST",
    accessToken,
    forwardedFor,
  }: BackendRequest = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (forwardedFor) headers["X-Forwarded-For"] = forwardedFor;

  let response: Response;
  try {
    response = await fetch(`${env.backendUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BackendError(503, "backend_unreachable", UNREACHABLE);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data ?? {}) as { code?: unknown; message?: unknown };
    throw new BackendError(
      response.status,
      typeof error.code === "string" ? error.code : "backend_error",
      typeof error.message === "string" ? error.message : UNREACHABLE,
    );
  }
  return data as T;
}
