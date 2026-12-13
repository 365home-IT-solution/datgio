import { Injectable, Logger } from "@nestjs/common";
import nodemailer from "nodemailer";
import { apiError } from "../common/errors.js";
import { IntegrationSettingsService } from "./integration-settings.service.js";

export type MailMessage = { to: string; subject: string; html: string };

/**
 * Gửi email qua SMTP theo cấu hình admin đã nhập ở "Email (SMTP)" (như cấu hình mail của 365sport). Chưa cấu hình thì báo lỗi
 * rõ ràng để admin biết cần nhập gì, không âm thầm bỏ qua.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly settings: IntegrationSettingsService) {}

  /** Đã nhập đủ máy chủ, cổng và địa chỉ gửi đi chưa */
  configured() {
    return Boolean(
      this.settings.get("SMTP_HOST") &&
      this.settings.get("SMTP_PORT") &&
      this.settings.get("SMTP_FROM"),
    );
  }

  private transport() {
    const host = this.settings.get("SMTP_HOST");
    const port = Number(this.settings.get("SMTP_PORT"));
    if (!host || !Number.isInteger(port) || port <= 0 || !this.settings.get("SMTP_FROM")) {
      throw apiError(
        422,
        "smtp_not_configured",
        "Chưa cấu hình email: nhập máy chủ, cổng và địa chỉ gửi đi ở mục Email (SMTP).",
      );
    }
    const mode = this.settings.get("SMTP_ENCRYPTION") ?? (port === 465 ? "ssl" : "tls");
    const user = this.settings.get("SMTP_USER");
    const timeout = (Number(this.settings.get("SMTP_TIMEOUT")) || 30) * 1000;
    return nodemailer.createTransport({
      host,
      port,
      secure: mode === "ssl",
      requireTLS: mode === "tls",
      ignoreTLS: mode === "none",
      auth: user ? { user, pass: this.settings.get("SMTP_PASSWORD") ?? "" } : undefined,
      connectionTimeout: timeout,
      greetingTimeout: timeout,
      socketTimeout: timeout,
    });
  }

  async send(message: MailMessage) {
    const transport = this.transport();
    try {
      await transport.sendMail({ from: this.settings.get("SMTP_FROM"), ...message });
    } catch (error) {
      this.logger.warn(`Gửi email lỗi: ${(error as Error).message}`);
      throw apiError(
        502,
        "smtp_failed",
        `Không gửi được email: ${(error as Error).message}. Kiểm tra lại máy chủ, cổng, mã hoá, tài khoản và mật khẩu.`,
      );
    } finally {
      transport.close();
    }
  }

  /** Gửi thư thử để admin kiểm tra cấu hình */
  async sendTest(to: string) {
    await this.send({
      to,
      subject: "Thư thử từ datgio.vn",
      html: "<p>Đây là thư thử. Nếu bạn đọc được thư này, cấu hình email (SMTP) đã đúng.</p>",
    });
    return { ok: true as const, to };
  }
}
