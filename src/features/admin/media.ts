import type { MediaFilter, MediaListItem } from "@/types/admin";

/** Thư mục ảnh công khai (khớp `PUBLIC_IMAGE_FOLDERS` ở backend) */
export const MEDIA_FOLDERS = [
  { key: "rooms", label: "Phòng" },
  { key: "courts", label: "Sân thể thao" },
  { key: "posts", label: "Bài viết" },
  { key: "amenities", label: "Tiện ích" },
  { key: "services", label: "Dịch vụ" },
  { key: "banners", label: "Banner" },
  { key: "avatars", label: "Ảnh đại diện" },
  { key: "other", label: "Khác" },
] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number]["key"];

export const folderLabel = (key: string | null): string =>
  MEDIA_FOLDERS.find((folder) => folder.key === key)?.label ?? key ?? "—";

/** 3 cỡ WebP worker sinh ra, dùng cho srcset (khớp `IMAGE_SIZES` ở backend) */
export const MEDIA_SIZES = [
  { key: "large", width: 1200, use: "Máy tính, ảnh bìa" },
  { key: "medium", width: 768, use: "Máy tính bảng, khung bài viết" },
  { key: "thumb", width: 400, use: "Điện thoại, danh sách" },
] as const;

export const ALT_MAX = 255;
export const TITLE_MAX = 255;
export const CAPTION_MAX = 1000;

/** Giới hạn tải lên khớp backend */
export const MAX_UPLOAD_MB = 15;
export const ACCEPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Ảnh đã xử lý xong mà chưa có alt: cần nhắc vì ảnh hưởng SEO và trợ năng */
export const missingAlt = (item: MediaListItem): boolean =>
  item.status === "completed" && !item.altText?.trim();

/** URL nhỏ nhất đã có, dùng cho ảnh xem trước trong lưới */
export const thumbUrl = (item: MediaListItem): string | null =>
  item.urls.thumb ?? item.urls.medium ?? item.urls.large;

export const MEDIA_FILTERS: { key: MediaFilter; label: string; hint: string }[] = [
  { key: "all", label: "Tất cả", hint: "Mọi ảnh trong thư viện" },
  { key: "used", label: "Đang dùng", hint: "Đã gắn phòng, bài viết" },
  { key: "unused", label: "Chưa dùng", hint: "Sẽ được dọn tự động" },
  { key: "processing", label: "Đang xử lý", hint: "Worker đang nén ảnh" },
  { key: "failed", label: "Lỗi", hint: "Cần tải lại" },
];
