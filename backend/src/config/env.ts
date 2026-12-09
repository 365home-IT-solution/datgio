import { z } from "zod";

const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

const secret = z.string().min(32, "cần ít nhất 32 ký tự");

/** Đường dẫn thư mục tuỳ chọn: bỏ trống coi như không đặt */
const optionalDir = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

/** Biến để trống (`KEY=`) coi như không đặt */
const blank = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    schema.optional(),
  );

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    /**
     * Bật các tác vụ nền chạy trong API (vòng đời đơn, thông báo hẹn giờ, gói đối tác, camera). Chạy nhiều bản API thì
     * đặt `false` ở mọi bản trừ một bản (xem `common/schedulers.ts`). Giá trị thật được đọc ở đó từ process.env.
     */
    RUN_SCHEDULERS: z.enum(["true", "false"]).default("true"),
    DATABASE_URL: z.url(),
    /**
     * Schema chứa các bảng (vd `365home` khi nhập từ bản dump v3). Adapter `pg` không đọc `?schema=` trong
     * DATABASE_URL; PrismaService dùng giá trị này cho truy vấn Prisma sinh và đặt `search_path` cho SQL thô.
     * Chỉ nhận tên schema đơn giản vì giá trị được đưa vào tham số kết nối.
     */
    DATABASE_SCHEMA: z
      .string()
      .regex(/^[A-Za-z0-9_]+$/, "chỉ gồm chữ, số và dấu gạch dưới")
      .default("public"),
    /** Ký access token (và mã đăng ký tạm sau khi xác minh OTP số mới) */
    JWT_SECRET: secret,
    /** Ký refresh token (khác JWT_SECRET để lộ một khoá không giả được loại token kia) */
    JWT_REFRESH_SECRET: secret,
    /** Hạn access token, giây (mặc định 15 phút) */
    JWT_ACCESS_TTL: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60),
    /** Hạn refresh token, giây (mặc định 30 ngày) */
    JWT_REFRESH_TTL: z.coerce
      .number()
      .int()
      .positive()
      .default(30 * 24 * 60 * 60),
    /** Tên role (bảng roles) được coi là admin */
    ADMIN_ROLES: csv,
    /** "zns" = gửi OTP qua Zalo ZNS (chưa nối); "dev" = không gửi, chấp nhận mã 6 số bất kỳ */
    OTP_MODE: z.enum(["dev", "zns"]).default("zns"),
    /**
     * Proxy được tin để lấy IP thật của người dùng từ X-Forwarded-For (giới hạn số request theo IP),
     * vd server Next.js. Giá trị theo `trust proxy` của Express: "loopback", danh sách IP / dải mạng.
     */
    TRUST_PROXY: z.string().default("loopback"),
    /** Redis cho hàng đợi xử lý ảnh (BullMQ); dev: npm run db:up chạy Redis ở cổng 6380 */
    REDIS_URL: z.url().default("redis://localhost:6380"),
    /**
     * Thư mục gốc lưu tệp: `public/` (ảnh công khai, phục vụ qua MEDIA_PUBLIC_URL), `private/` (giấy tờ,
     * hợp đồng), `tmp/` (file gốc chờ worker xử lý). Dev: backend/storage (git bỏ qua).
     */
    MEDIA_ROOT: z.string().min(1).default("storage"),
    /**
     * Đặt riêng từng thư mục khi bố trí trên server không theo `MEDIA_ROOT/{public,private,tmp}` (vd
     * ảnh công khai nằm thẳng ở thư mục gốc của media.365home.vn). Không đặt thì suy ra từ MEDIA_ROOT.
     */
    MEDIA_PUBLIC_DIR: optionalDir,
    MEDIA_PRIVATE_DIR: optionalDir,
    MEDIA_TMP_DIR: optionalDir,
    /** URL công khai của thư mục `public/`, vd https://media.365home.vn (dev: backend tự phục vụ /media) */
    MEDIA_PUBLIC_URL: z.url().default("http://localhost:4000/media"),
    /**
     * Tài khoản nhận tiền chuyển khoản (VietQR) mặc định của nền tảng, dùng khi đối tác của sân chưa có tài khoản riêng
     * (bảng `partner_sepay_accounts`). Đặt cả ba hoặc không đặt: BIN ngân hàng 6 số, số tài khoản, tên chủ tài khoản.
     */
    PAYMENT_BANK_BIN: blank(
      z
        .string()
        .trim()
        .regex(/^\d{6}$/, "BIN ngân hàng gồm 6 chữ số"),
    ),
    PAYMENT_BANK_ACCOUNT: blank(
      z
        .string()
        .trim()
        .regex(/^\d{6,20}$/, "số tài khoản gồm 6 đến 20 chữ số"),
    ),
    PAYMENT_BANK_HOLDER: blank(z.string().trim().max(100)),
    /**
     * Token xác thực webhook Pay2S (my.pay2s.vn > Danh sách webhook > biểu tượng chìa khoá). Pay2S gửi kèm
     * `Authorization: Bearer <token>`. Không đặt thì endpoint /webhooks/pay2s tắt (503).
     */
    PAY2S_WEBHOOK_TOKEN: blank(z.string().trim().min(16, "token webhook tối thiểu 16 ký tự")),
    /**
     * Khoá API của webhook Sepay (my.sepay.vn > Tích hợp Webhooks > kiểu chứng thực API Key). Sepay gửi kèm
     * `Authorization: Apikey <khoá>`. Không đặt thì endpoint /webhooks/sepay tắt (503).
     */
    SEPAY_WEBHOOK_KEY: blank(z.string().trim().min(16, "khoá webhook tối thiểu 16 ký tự")),
    /**
     * Checksum key của kênh thanh toán PayOS (my.payos.vn > Kênh thanh toán). Webhook PayOS ký dữ liệu bằng khoá này
     * (HMAC SHA256). Không đặt thì endpoint /webhooks/payos tắt (503).
     */
    PAYOS_CHECKSUM_KEY: blank(z.string().trim().min(16, "checksum key tối thiểu 16 ký tự")),
    /** Client ID và API Key của kênh PayOS dùng chung của nền tảng (đối tác chưa tự nhập khoá riêng thì dùng cặp này) */
    PAYOS_CLIENT_ID: blank(z.string().trim().min(8, "client id tối thiểu 8 ký tự")),
    PAYOS_API_KEY: blank(z.string().trim().min(8, "api key tối thiểu 8 ký tự")),
    /** Địa chỉ API PayOS; đổi khi thử với bản giả lập */
    PAYOS_API_URL: z.url().default("https://api-merchant.payos.vn"),
    /** Trang khách quay về sau khi thanh toán hoặc huỷ ở PayOS */
    PAYOS_RETURN_URL: z.url().default("http://localhost:3000/account/"),
    /** Tên ngân hàng hiện cho khách (vd "Vietcombank"), không bắt buộc */
    PAYMENT_BANK_NAME: blank(z.string().trim().max(100)),
    /** Backend tự phục vụ `public/` ở /media (dev); production để web server (media.365home.vn) phục vụ */
    MEDIA_SERVE_STATIC: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => (value === undefined ? undefined : value === "true")),
    /** Bật tính năng "Tìm bạn chơi" (ghép kèo) như `FEATURE_OPEN_MATCH` của 365sport; mặc định tắt */
    FEATURE_OPEN_MATCH: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    /** Bật tài liệu API (Swagger) ở /docs; mặc định bật khi không phải production */
    SWAGGER_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => (value === undefined ? undefined : value === "true")),
  })
  .superRefine((env, ctx) => {
    const bank = [env.PAYMENT_BANK_BIN, env.PAYMENT_BANK_ACCOUNT, env.PAYMENT_BANK_HOLDER];
    if (bank.some(Boolean) && !bank.every(Boolean)) {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_BANK_BIN"],
        message:
          "đặt đủ PAYMENT_BANK_BIN, PAYMENT_BANK_ACCOUNT và PAYMENT_BANK_HOLDER, hoặc bỏ cả ba",
      });
    }
    if (env.NODE_ENV !== "production") return;
    if (env.OTP_MODE === "dev") {
      ctx.addIssue({
        code: "custom",
        path: ["OTP_MODE"],
        message: "không dùng OTP_MODE=dev ở production",
      });
    }
    for (const key of ["JWT_SECRET", "JWT_REFRESH_SECRET"] as const) {
      if (env[key].startsWith("change-me")) {
        ctx.addIssue({ code: "custom", path: [key], message: "còn giá trị mẫu change-me" });
      }
    }
    if (env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_REFRESH_SECRET"],
        message: "phải khác JWT_SECRET",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Kiểm tra biến môi trường cho `ConfigModule` (`validate`). Thiếu biến hoặc sai giá trị thì dừng ngay
 * khi khởi động, không chạy với cấu hình hỏng.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Biến môi trường không hợp lệ:\n${problems}`);
  }
  return result.data;
}
