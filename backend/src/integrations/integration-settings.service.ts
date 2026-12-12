import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { openSecret, sealSecret } from "../common/secret-box.js";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { FIELD_BY_KEY, INTEGRATION_GROUPS } from "./integration-fields.js";

const PURPOSE = "integration-settings";
const REFRESH_MS = 30_000;

export const integrationBody = z.object({
  /** Khoá không gửi = giữ nguyên; chuỗi rỗng = xoá (quay về biến môi trường) */
  values: z.record(z.string(), z.string().max(8000)),
});

/**
 * Cấu hình dịch vụ ngoài do admin nhập (PayOS, Zalo, Firebase, email, Telegram). Đọc ưu tiên giá trị admin đã lưu, không có
 * thì dùng biến môi trường cùng tên. Giá trị được nạp vào bộ nhớ và làm mới mỗi 30 giây để nhiều bản API cùng thấy thay đổi.
 */
@Injectable()
export class IntegrationSettingsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(IntegrationSettingsService.name);
  private cache = new Map<string, string>();
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get secret() {
    return this.config.get("JWT_SECRET", { infer: true });
  }

  async onModuleInit() {
    await this.reload();
    this.timer = setInterval(() => void this.reload(), REFRESH_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async reload() {
    try {
      const rows = await this.prisma.court_integration_settings.findMany();
      const next = new Map<string, string>();
      for (const row of rows) {
        const value = row.is_secret ? openSecret(row.value, this.secret, PURPOSE) : row.value;
        if (value === null) this.log.warn(`Không giải mã được cấu hình ${row.key}`);
        else next.set(row.key, value);
      }
      this.cache = next;
    } catch (error) {
      this.log.warn(`Không nạp được cấu hình tích hợp: ${(error as Error).message}`);
    }
  }

  /** Giá trị admin đã lưu, không có thì biến môi trường; `undefined` khi chưa cấu hình */
  get(key: string): string | undefined {
    const stored = this.cache.get(key);
    if (stored) return stored;
    const env = (this.config.get as (name: string) => unknown)(key);
    return typeof env === "string" && env ? env : process.env[key] || undefined;
  }

  /** Cấu hình để hiện trên trang admin: khoá bí mật chỉ cho biết đã đặt hay chưa */
  view() {
    return INTEGRATION_GROUPS.map((group) => ({
      key: group.key,
      tab: group.tab,
      title: group.title,
      description: group.description,
      fields: group.fields.map((field) => {
        const stored = this.cache.get(field.key);
        const fromEnv = stored ? undefined : this.get(field.key);
        const source: "admin" | "env" | null = stored ? "admin" : fromEnv ? "env" : null;
        return {
          key: field.key,
          label: field.label,
          kind: field.kind,
          hint: field.hint ?? null,
          options: field.options ?? null,
          source,
          hasValue: source !== null,
          value: field.kind === "secret" || source === null ? null : (stored ?? fromEnv ?? null),
        };
      }),
    }));
  }

  async save(values: Record<string, string>) {
    const entries = Object.entries(values);
    for (const [key, raw] of entries) {
      const field = FIELD_BY_KEY.get(key);
      if (!field) throw apiError(400, "unknown_setting", `Không có cấu hình ${key}.`);
      const value = raw.trim();
      if (field.kind === "select" && value && !field.options?.some((o) => o.value === value)) {
        throw apiError(422, "invalid_setting", `Giá trị ${key} không hợp lệ.`);
      }
      if (key === "OTP_MODE" && value === "dev" && process.env.NODE_ENV === "production") {
        throw apiError(422, "otp_dev_forbidden", "Không dùng chế độ OTP thử nghiệm ở production.");
      }
      if (key === "PAYOS_RETURN_URL" && value && !/^https?:\/\//.test(value)) {
        throw apiError(422, "invalid_setting", "Trang quay về phải bắt đầu bằng http hoặc https.");
      }
      if (key === "SITE_PRIMARY_COLOR" && value && !/^#[0-9a-fA-F]{3,8}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Màu chủ đạo phải dạng #rrggbb.");
      }
      if (key === "BRAND_LOGO_HEIGHT" && value && !/^\d{2,3}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Chiều cao logo là số pixel từ 16 đến 120.");
      }
      if (key === "BRAND_LOGO_HEIGHT" && value && (Number(value) < 16 || Number(value) > 120)) {
        throw apiError(422, "invalid_setting", "Chiều cao logo là số pixel từ 16 đến 120.");
      }
      if (key === "GA_ID" && value && !/^(G|UA|AW)-[\w-]{4,30}$/.test(value)) {
        throw apiError(
          422,
          "invalid_setting",
          "Mã đo lường Google Analytics chưa đúng (vd G-XXXXXXXXXX).",
        );
      }
      if (key === "GTM_ID" && value && !/^GTM-[A-Z0-9]{4,12}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Mã Tag Manager chưa đúng (vd GTM-XXXXXXX).");
      }
      if (key === "SEO_CANONICAL" && value && !/^https?:\/\//.test(value)) {
        throw apiError(422, "invalid_setting", "Canonical phải bắt đầu bằng http hoặc https.");
      }
      if (key === "CONTACT_FORM_ID" && value && !/^\d{1,9}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Mã biểu mẫu phải là số.");
      }
      if (
        key === "POPUP_DELAY_SECONDS" &&
        value &&
        (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > 300)
      ) {
        throw apiError(422, "invalid_setting", "Thời gian trễ là số giây từ 1 đến 300.");
      }
      if (
        key === "POPUP_SCROLL_PERCENT" &&
        value &&
        (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > 100)
      ) {
        throw apiError(422, "invalid_setting", "Phần trăm cuộn từ 1 đến 100.");
      }
      if (key === "POPUP_BUTTON_URL" && value && !/^(\/(?!\/)|https?:\/\/)/.test(value)) {
        throw apiError(
          422,
          "invalid_setting",
          "Đường dẫn nút phải bắt đầu bằng / hoặc http(s)://.",
        );
      }
      if (key === "SMTP_PORT" && value && !/^\d{2,5}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Cổng SMTP phải là số.");
      }
      if (key === "SMTP_TIMEOUT" && value && !/^\d{1,3}$/.test(value)) {
        throw apiError(422, "invalid_setting", "Thời gian chờ SMTP là số giây.");
      }
      if (key === "MAIL_TO" && value) {
        const mails = value.split(",").map((item) => item.trim());
        if (mails.some((mail) => !z.string().email().safeParse(mail).success)) {
          throw apiError(
            422,
            "invalid_setting",
            "Email nhận thông báo chưa đúng, ngăn cách bằng dấu phẩy.",
          );
        }
      }
      if (key === "FCM_SERVICE_ACCOUNT" && value) {
        try {
          const json = JSON.parse(value) as { client_email?: unknown; private_key?: unknown };
          if (typeof json.client_email !== "string" || typeof json.private_key !== "string") {
            throw new Error("thiếu trường");
          }
        } catch {
          throw apiError(
            422,
            "invalid_setting",
            "Service account phải là JSON hợp lệ của Firebase.",
          );
        }
      }
    }
    const now = new Date();
    for (const [key, raw] of entries) {
      const value = raw.trim();
      if (!value) {
        await this.prisma.court_integration_settings.deleteMany({ where: { key } });
        this.cache.delete(key);
        continue;
      }
      const isSecret = FIELD_BY_KEY.get(key)?.kind === "secret";
      const stored = isSecret ? sealSecret(value, this.secret, PURPOSE) : value;
      await this.prisma.court_integration_settings.upsert({
        where: { key },
        create: { key, value: stored, is_secret: isSecret, updated_at: now },
        update: { value: stored, is_secret: isSecret, updated_at: now },
      });
      this.cache.set(key, value);
    }
    return this.view();
  }
}
