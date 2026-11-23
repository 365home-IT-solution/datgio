import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { apiError } from "../common/errors.js";
import { RateLimiter } from "../common/rate-limiter.js";
import type { Env } from "../config/env.js";

export const OTP_TTL_SECONDS = 300;
export const OTP_RESEND_SECONDS = 60;

/**
 * Mã OTP đăng nhập gửi qua Zalo ZNS.
 * Chưa nối Zalo OA / mẫu ZNS: `OTP_MODE=zns` trả 503 (không có đường tắt ở production);
 * `OTP_MODE=dev` không gửi tin, chấp nhận mã 6 số bất kỳ để làm giao diện (cấm ở production).
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  /** Gửi lại sau 60 giây, tối đa 5 lần / giờ cho mỗi số */
  private readonly resendLimit = new RateLimiter(1, OTP_RESEND_SECONDS * 1000);
  private readonly hourlyLimit = new RateLimiter(5, 60 * 60_000);
  /** Tối đa 5 lần nhập mã / 15 phút cho mỗi số */
  private readonly verifyLimit = new RateLimiter(5, 15 * 60_000);

  constructor(private readonly config: ConfigService<Env, true>) {}

  private get devMode() {
    return this.config.get("OTP_MODE", { infer: true }) === "dev";
  }

  send(phone: string) {
    if (!this.devMode) {
      throw apiError(
        503,
        "otp_unavailable",
        "Đăng nhập bằng mã Zalo đang được kết nối. Vui lòng quay lại sau.",
      );
    }
    this.resendLimit.consume(
      phone,
      `Vui lòng chờ ${OTP_RESEND_SECONDS} giây trước khi gửi lại mã.`,
    );
    this.hourlyLimit.consume(phone, "Bạn đã yêu cầu quá nhiều mã. Vui lòng thử lại sau.");
    this.logger.log(
      `OTP_MODE=dev: không gửi tin Zalo, số ${phone.slice(0, 4)}*** nhập mã 6 số bất kỳ`,
    );
    return { expiresIn: OTP_TTL_SECONDS, resendIn: OTP_RESEND_SECONDS };
  }

  verify(phone: string, code: string) {
    this.verifyLimit.consume(phone, "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.");
    const valid = this.devMode && /^\d{6}$/.test(code);
    if (!valid) throw apiError(400, "invalid_otp", "Mã xác minh không đúng hoặc đã hết hạn.");
    this.verifyLimit.reset(phone);
  }
}
