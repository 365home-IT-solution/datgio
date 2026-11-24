import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.js";

/** Hàng đợi BullMQ xử lý ảnh công khai (API nhận ảnh đẩy vào, worker lấy ra) */
export const IMAGE_QUEUE = "media-images";

/** Nhóm trạng thái của trang thư viện ảnh */
export const MEDIA_FILTERS = ["all", "used", "unused", "processing", "failed"] as const;
export type MediaFilter = (typeof MEDIA_FILTERS)[number];

/** Job: id dòng `media_files` cần xử lý */
export type ImageJobData = { mediaId: string };

/** Thư mục ảnh công khai (disk `public`) theo loại; giấy tờ bảo mật dùng API khác */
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

/** 3 cỡ WebP cho srcset: rộng 1200 / 768 / 400px (không phóng to ảnh nhỏ hơn) */
export const IMAGE_SIZES = [
  { key: "large", width: 1200 },
  { key: "medium", width: 768 },
  { key: "thumb", width: 400 },
] as const;

/** Giới hạn ảnh tải lên: 15 MB, tối đa 40 megapixel (chặn ảnh "bom" giải nén) */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;

/** Định dạng nhận (kiểm tra bằng chữ ký đầu file, không tin đuôi file / mime trình duyệt gửi) */
export const IMAGE_FORMATS = ["jpeg", "png", "webp", "avif"] as const;

/** Số ảnh worker xử lý cùng lúc: chừa CPU cho API */
export const WORKER_CONCURRENCY = 2;

/** Đường dẫn tuyệt đối của các thư mục lưu trữ dưới MEDIA_ROOT */
export type StorageEnv = {
  MEDIA_ROOT: string;
  MEDIA_PUBLIC_DIR?: string;
  MEDIA_PRIVATE_DIR?: string;
  MEDIA_TMP_DIR?: string;
};

/**
 * Thư mục lưu tệp: mặc định `MEDIA_ROOT/{public,private,tmp}`, mỗi thư mục có thể đặt riêng bằng
 * `MEDIA_PUBLIC_DIR`, `MEDIA_PRIVATE_DIR`, `MEDIA_TMP_DIR` (bố trí trên server khác với dev).
 */
export function storageDirs(env: StorageEnv) {
  const root = resolve(env.MEDIA_ROOT);
  return {
    public: resolve(env.MEDIA_PUBLIC_DIR ?? join(root, "public")),
    private: resolve(env.MEDIA_PRIVATE_DIR ?? join(root, "private")),
    tmp: resolve(env.MEDIA_TMP_DIR ?? join(root, "tmp")),
  };
}

/** `storageDirs` từ cấu hình đang chạy */
export function storageDirsOf(config: ConfigService<Env, true>) {
  return storageDirs({
    MEDIA_ROOT: config.get("MEDIA_ROOT", { infer: true }),
    MEDIA_PUBLIC_DIR: config.get("MEDIA_PUBLIC_DIR", { infer: true }),
    MEDIA_PRIVATE_DIR: config.get("MEDIA_PRIVATE_DIR", { infer: true }),
    MEDIA_TMP_DIR: config.get("MEDIA_TMP_DIR", { infer: true }),
  });
}

export async function ensureDir(path: string) {
  await mkdir(path, { recursive: true });
}

/** "rooms/2026/11/<uuid>-1200.webp" → URL công khai */
export const publicUrl = (base: string, path: string | null | undefined) =>
  path ? `${base.replace(/\/+$/, "")}/${path}` : null;
