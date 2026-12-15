import "server-only";

const trimSlash = (value: string) => value.replace(/\/+$/, "");

/** Biến môi trường phía server. Không import file này từ Client Component. */
export const env = {
  wordpressUrl: process.env.WORDPRESS_URL ? trimSlash(process.env.WORDPRESS_URL) : null,
  /** Plugin SEO trên WordPress: "yoast" (mặc định) hoặc "rankmath". */
  seoProvider: (process.env.WORDPRESS_SEO_PROVIDER === "rankmath" ? "rankmath" : "yoast") as
    "yoast" | "rankmath",
  /** Phục vụ uploads của WordPress qua domain chính (mặc định bật; `false` để tắt). */
  proxyUploads: process.env.WORDPRESS_PROXY_UPLOADS !== "false",
  revalidateSecret: process.env.WORDPRESS_REVALIDATE_SECRET ?? "",
  previewSecret: process.env.WORDPRESS_PREVIEW_SECRET ?? "",
  appUser: process.env.WORDPRESS_APP_USER ?? "",
  appPassword: process.env.WORDPRESS_APP_PASSWORD ?? "",
  /** Khoá gửi kèm mọi request tới REST API (giống NEXTJS_API_KEY trong wp-config.php). */
  apiKey: process.env.WORDPRESS_API_KEY ?? "",
  /** Gốc API backend NestJS (đăng nhập, dữ liệu nghiệp vụ), không có `/` cuối. */
  backendUrl: trimSlash(process.env.BACKEND_URL || "http://localhost:4000"),
  /** Bật tính năng kèo (Tìm bạn chơi): cùng giá trị với `FEATURE_OPEN_MATCH` của backend, tắt thì các trang kèo trả 404. */
  openMatchEnabled: process.env.FEATURE_OPEN_MATCH === "true",
  /** Khoá mã hoá cookie phiên NextAuth (>= 32 ký tự). */
  authSecret: process.env.NEXTAUTH_SECRET ?? "",
};

const SESSION_SECRET_MIN_LENGTH = 32;

/** Biến bắt buộc ở production (khớp cột "Bắt buộc" trong README). */
const REQUIRED = [
  "NEXT_PUBLIC_SITE_URL",
  "WORDPRESS_URL",
  "WORDPRESS_REVALIDATE_SECRET",
  "WORDPRESS_PREVIEW_SECRET",
  "BACKEND_URL",
  "NEXTAUTH_URL",
  "NEXTAUTH_SECRET",
] as const;

/** Giá trị mẫu trong `.env.example` — không được dùng ở production. */
const isPlaceholder = (value: string) =>
  value.startsWith("change-me") || value === "https://cms.example.com";

/**
 * Danh sách lỗi cấu hình (rỗng nếu hợp lệ). Chỉ nêu TÊN biến, không bao giờ in giá trị.
 */
export function envProblems(): string[] {
  const problems: string[] = [];
  // NEXT_PUBLIC_* phải viết đầy đủ tên để Next.js thay giá trị lúc build
  const values: Record<(typeof REQUIRED)[number], string | undefined> = {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    WORDPRESS_URL: process.env.WORDPRESS_URL,
    WORDPRESS_REVALIDATE_SECRET: process.env.WORDPRESS_REVALIDATE_SECRET,
    WORDPRESS_PREVIEW_SECRET: process.env.WORDPRESS_PREVIEW_SECRET,
    BACKEND_URL: process.env.BACKEND_URL,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
  };

  for (const name of REQUIRED) {
    const value = values[name]?.trim() ?? "";
    if (!value) problems.push(`${name}: chưa được đặt`);
    else if (isPlaceholder(value)) problems.push(`${name}: vẫn là giá trị mẫu của .env.example`);
  }

  const secret = values.NEXTAUTH_SECRET ?? "";
  if (secret && !isPlaceholder(secret) && secret.length < SESSION_SECRET_MIN_LENGTH) {
    problems.push(`NEXTAUTH_SECRET: phải dài tối thiểu ${SESSION_SECRET_MIN_LENGTH} ký tự`);
  }
  return problems;
}

/**
 * Dừng server khi cấu hình production sai. Gọi từ `src/instrumentation.ts` (chỉ runtime Node.js).
 * Nếu chỉ throw, Next.js vẫn giữ tiến trình và trả 500 cho mọi request; thoát hẳn để nền tảng
 * deploy báo lỗi khởi động thay vì coi server là đang chạy.
 */
export function assertProductionEnv(): void {
  const problems = envProblems();
  if (problems.length === 0) return;
  console.error(
    `✖ Cấu hình biến môi trường không hợp lệ:\n${problems.map((p) => `  - ${p}`).join("\n")}\n` +
      "Xem bảng “Biến môi trường” trong README.md và file .env.example.",
  );
  process.exit(1);
}
