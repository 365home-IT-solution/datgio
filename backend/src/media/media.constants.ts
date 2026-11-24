import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.js";

/** Hàng đợi BullMQ xử lý ảnh công khai (API nhận ảnh đẩy vào, worker lấy ra) */
export const IMAGE_QUEUE = "media-images";

/** Thư mục tài liệu nội bộ (disk `private`): hợp đồng, pháp lý, PCCC, giấy phép kinh doanh, khác */
export const PRIVATE_DOC_FOLDERS = ["contracts", "legal", "pccc", "gpkd", "other"] as const;
export type PrivateDocFolder = (typeof PRIVATE_DOC_FOLDERS)[number];

/** Tài liệu nội bộ tối đa 20 MB mỗi tệp */
export const MAX_DOC_BYTES = 20 * 1024 * 1024;

/** Nhóm trạng thái của trang thư viện ảnh */
export const MEDIA_FILTERS = ["all", "used", "unused", "processing", "failed", "trash"] as const;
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

/** Tên hiển thị của các thư mục hệ thống (thư mục gốc, không xoá được) */
export const SYSTEM_FOLDER_LABELS: Record<PublicImageFolder, string> = {
  rooms: "Phòng",
  courts: "Sân thể thao",
  posts: "Bài viết",
  amenities: "Tiện ích",
  services: "Dịch vụ",
  banners: "Banner",
  avatars: "Ảnh đại diện",
  other: "Khác",
};

/**
 * Thư mục ảnh có thể lồng nhau (cha → con). Đường dẫn thư mục là các đoạn chữ thường không dấu nối bằng `/`
 * (vd `rooms/phong-deluxe`), cũng chính là thư mục chứa file trên máy chủ ảnh và nằm trong URL ảnh
 * (`media.365home.vn/rooms/phong-deluxe/2026/11/ten-anh-3f2a9c1b.jpg`): URL có nghĩa, gọn, không dấu, chuẩn SEO.
 */
export const MAX_FOLDER_DEPTH = 6;
/** Cột `media_files.folder` dài tối đa 100 ký tự */
export const MAX_FOLDER_PATH = 100;
export const MAX_FOLDER_SEGMENT = 40;
export const FOLDER_PATH = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,5}$/;
/** Tên đoạn không được trùng thư mục kỹ thuật của máy chủ ảnh */
export const RESERVED_FOLDER_SEGMENTS = ["tmp", "private", "public"] as const;

/**
 * Điều kiện lọc `media_files.folder` thuộc một trong các thư mục gốc hoặc thư mục con của chúng
 * (vd gốc `courts` khớp `courts` và `courts/san-7-a`).
 */
export const folderUnder = (roots: readonly string[]) => ({
  OR: roots.flatMap((root) => [{ folder: root }, { folder: { startsWith: `${root}/` } }]),
});

/**
 * Chuỗi thân thiện URL / tên file: chữ thường, bỏ dấu tiếng Việt, ký tự lạ thành dấu gạch ngang, không gạch đầu
 * cuối hay gạch liên tiếp, cắt tại `max` ký tự (cắt xong bỏ gạch thừa). Rỗng nếu không còn ký tự hợp lệ.
 */
export function slugify(text: string, max = 60): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** Giới hạn ảnh tải lên: 15 MB, tối đa 40 megapixel (chặn ảnh "bom" giải nén) */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;

/** Định dạng nhận (kiểm tra bằng chữ ký đầu file, không tin đuôi file / mime trình duyệt gửi) */
export const IMAGE_FORMATS = ["jpeg", "png", "webp", "avif"] as const;

/** Số ảnh tối đa một lần "Dọn sạch thùng rác" (làm tiếp lần sau nếu còn) */
export const TRASH_EMPTY_MAX = 1000;

/** Dọn rác ảnh: lịch chạy (đêm, giờ của server) và các hạn */
export const CLEANUP_JOB = "cleanup";
export const CLEANUP_SCHEDULER = "media-cleanup";
export const CLEANUP_CRON = "0 3 * * *";
/** Ảnh chưa gắn vào đâu quá số giờ này thì chuyển vào thùng rác */
export const ORPHAN_HOURS = 24;
/** Ảnh trong thùng rác quá số ngày này thì xoá vĩnh viễn */
export const TRASH_DAYS = 30;
/** Ảnh "đang xử lý" quá số phút này coi là kẹt, đánh dấu lỗi */
export const STUCK_MINUTES = 60;
/** File gốc thừa trong tmp quá số giờ này thì xoá */
export const TMP_HOURS = 24;
/** Số ảnh tối đa mỗi nhóm trong một lần dọn */
export const CLEANUP_BATCH = 500;

/** Số ảnh tối đa mỗi lần xoá hàng loạt */
export const BULK_DELETE_MAX = 100;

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

/**
 * Tên file do multer đọc theo Latin-1 trong khi trình duyệt gửi UTF-8, nên chữ có dấu bị vỡ ("ảnh" thành
 * "á°£nh"). Đọc lại các byte đó theo UTF-8; tên đã đúng sẵn (có ký tự ngoài Latin-1) hoặc không phải UTF-8
 * hợp lệ thì giữ nguyên.
 */
export function decodeFileName(name: string): string {
  if ([...name].some((char) => char.charCodeAt(0) > 0xff)) return name;
  const decoded = Buffer.from(name, "latin1").toString("utf8");
  return decoded.includes("�") ? name : decoded;
}

/** "rooms/2026/11/<uuid>-1200.webp" → URL công khai */
export const publicUrl = (base: string, path: string | null | undefined) =>
  path ? `${base.replace(/\/+$/, "")}/${path}` : null;

/** Chiều rộng (px) của các kích thước theo thiết bị; ảnh gốc nhỏ hơn thì dùng luôn file gốc, không phóng to */
export const VARIANT_SIZES = { desktop: 1920, tablet: 1024, mobile: 640 } as const;
export type VariantKey = keyof typeof VARIANT_SIZES;
export const VARIANT_KEYS = Object.keys(VARIANT_SIZES) as VariantKey[];
/** Số ảnh tối đa mỗi lần tạo kích thước (ảnh được xử lý lần lượt trong tiến trình API) */
export const VARIANT_BATCH_MAX = 10;
