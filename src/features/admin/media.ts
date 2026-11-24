import type { MediaFilter, MediaFolder, MediaListItem } from "@/types/admin";

/** Tên hiển thị của thư mục hệ thống, dùng khi chưa có cây thư mục từ máy chủ */
const SYSTEM_FOLDER_LABELS: Record<string, string> = {
  rooms: "Phòng",
  courts: "Sân thể thao",
  posts: "Bài viết",
  amenities: "Tiện ích",
  services: "Dịch vụ",
  banners: "Banner",
  avatars: "Ảnh đại diện",
  other: "Khác",
};

/** Thư mục mặc định khi tải ảnh lên nếu không chọn */
export const DEFAULT_FOLDER = "other";

/** Đường dẫn thư mục thành chuỗi dễ đọc "Phòng › Phòng Deluxe" theo tên hiển thị trong cây thư mục */
export function folderTrail(path: string | null, folders: MediaFolder[] = []): string {
  if (!path) return "—";
  const parts = path.split("/");
  return parts
    .map((part, index) => {
      const prefix = parts.slice(0, index + 1).join("/");
      return (
        folders.find((folder) => folder.path === prefix)?.label ??
        SYSTEM_FOLDER_LABELS[prefix] ??
        part
      );
    })
    .join(" › ");
}

/**
 * Tên thư mục của máy thành tên thư mục ảnh: bỏ khoảng trắng thừa, tối đa 60 ký tự; tên không còn chữ cái hoặc chữ số
 * (sau khi bỏ dấu) thì dùng tên chung "Thư mục" vì đường dẫn không dấu sẽ rỗng.
 */
export function dirToFolderName(name: string): string {
  const label = name.trim().replace(/\s+/g, " ").slice(0, 60).trim();
  const plain = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d");
  return /[a-z0-9]/i.test(plain) ? label : "Thư mục";
}

/** Lựa chọn thư mục cho ô chọn: thụt đầu dòng theo cấp để thấy quan hệ cha - con */
export const folderOptions = (folders: MediaFolder[]) =>
  folders.map((folder) => ({
    value: folder.path,
    label: `${"– ".repeat(folder.depth - 1)}${folder.label}`,
  }));

/** 3 cỡ WebP của ảnh tải lên trước khi chuyển sang giữ nguyên file gốc (ảnh mới chỉ có một file) */
export const MEDIA_SIZES = [
  { key: "large", width: 1200, use: "Máy tính, ảnh bìa" },
  { key: "medium", width: 768, use: "Máy tính bảng, khung bài viết" },
  { key: "thumb", width: 400, use: "Điện thoại, danh sách" },
] as const;

/** Kích thước ảnh theo thiết bị (khớp `VARIANT_SIZES` ở backend) */
export const VARIANT_SIZES = [
  { key: "desktop", label: "Máy tính", width: 1920 },
  { key: "tablet", label: "Máy tính bảng", width: 1024 },
  { key: "mobile", label: "Điện thoại", width: 640 },
] as const;

/** Số ảnh tối đa mỗi lần tạo kích thước (khớp VARIANT_BATCH_MAX ở backend) */
export const VARIANT_BATCH = 10;

/** Ảnh còn thiếu ít nhất một kích thước theo thiết bị */
export const missingVariants = (item: MediaListItem): boolean =>
  item.status === "completed" && VARIANT_SIZES.some((size) => !item.variants[size.key]);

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
  { key: "trash", label: "Thùng rác", hint: "Chờ xoá vĩnh viễn" },
];
