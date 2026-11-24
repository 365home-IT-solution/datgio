import "server-only";
import { env } from "@/config/env";
import type { MediaImage } from "@/types/admin";
import { BackendError, backendFetch } from "./client";

/** Thư mục ảnh công khai backend nhận (`backend/src/media/media.constants.ts`) */
export const PUBLIC_IMAGE_FOLDERS = [
  "rooms",
  "courts",
  "posts",
  "amenities",
  "services",
  "banners",
  "avatars",
  "other",
] as const;
export type PublicImageFolder = (typeof PUBLIC_IMAGE_FOLDERS)[number];

/** Giới hạn khớp backend: 15 MB mỗi ảnh */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

/**
 * API ảnh của backend (`backend/src/media/media.controller.ts`). Upload gửi multipart (không qua
 * `backendFetch` vì body là FormData), cùng cách đổi lỗi thành `BackendError`.
 */
export const mediaApi = {
  async uploadImage(
    token: string,
    file: File,
    folder: PublicImageFolder,
    forwardedFor?: string | null,
  ): Promise<MediaImage> {
    const body = new FormData();
    body.append("folder", folder);
    body.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(`${env.backendUrl}/media/images`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(forwardedFor && { "X-Forwarded-For": forwardedFor }),
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ 365home.");
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as { code?: unknown; message?: unknown };
      throw new BackendError(
        response.status,
        typeof error.code === "string" ? error.code : "upload_failed",
        typeof error.message === "string" ? error.message : "Không tải được ảnh lên.",
      );
    }
    return data as MediaImage;
  },

  get: (token: string, id: number) =>
    backendFetch<MediaImage>(`/media/${id}`, { method: "GET", accessToken: token }),
};

/** Giới hạn khớp backend: ảnh giấy tờ tối đa 8 MB */
export const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;

/** Đường dẫn ảnh riêng tư (CCCD) backend trả về, dạng `cccd/2026/11/<uuid>.jpg` */
export const CCCD_PATH = /^cccd\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** Ảnh giấy tờ riêng tư: tải lên và đọc lại, đều đi qua route của Next.js kèm token admin */
export const privateFilesApi = {
  async uploadCccd(
    token: string,
    file: File,
    forwardedFor?: string | null,
  ): Promise<{ path: string }> {
    const body = new FormData();
    body.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(`${env.backendUrl}/media/cccd`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(forwardedFor && { "X-Forwarded-For": forwardedFor }),
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ 365home.");
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as { code?: unknown; message?: unknown };
      throw new BackendError(
        response.status,
        typeof error.code === "string" ? error.code : "upload_failed",
        typeof error.message === "string" ? error.message : "Không tải được ảnh lên.",
      );
    }
    return data as { path: string };
  },

  /** Phản hồi gốc của backend (ảnh) để route chuyển tiếp thẳng cho trình duyệt */
  async read(token: string, path: string): Promise<Response> {
    try {
      return await fetch(`${env.backendUrl}/media/private?path=${encodeURIComponent(path)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ 365home.");
    }
  },
};
