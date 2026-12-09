import { createHash, timingSafeEqual } from "node:crypto";
import { Body, Controller, Headers, HttpCode, Post } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { z } from "zod";
import { Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { BankTransferService } from "./bank-transfer.service.js";

/** Webhook Sepay (docs.sepay.vn/tich-hop-webhooks): một giao dịch mỗi lần gọi; trường lạ được bỏ qua */
const payload = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  transferType: z.string().optional(),
  transferAmount: z.union([z.number(), z.string()]).transform(Number),
  content: z.string().nullish(),
  /** Nội dung đầy đủ của tin nhắn ngân hàng, dùng khi `content` trống */
  description: z.string().nullish(),
  accountNumber: z.union([z.string(), z.number()]).transform(String).nullish(),
});

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Webhook Sepay: khi ngân hàng báo có, tự ghi nhận tiền vào đơn theo mã đơn trong nội dung chuyển khoản, cùng luồng với
 * Pay2S. Xác thực bằng `Authorization: Apikey <khoá>` (`SEPAY_WEBHOOK_KEY`); chưa đặt khoá thì tắt.
 */
@ApiTags("webhooks")
@Controller("webhooks")
export class SepayWebhookController {
  constructor(
    private readonly transfers: BankTransferService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @SkipThrottle()
  @HttpCode(200)
  @Post("sepay")
  @ApiOperation({ summary: "Webhook Sepay: tự xác nhận đơn khi tiền chuyển khoản về" })
  async receive(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: unknown,
  ) {
    const key = this.config.get("SEPAY_WEBHOOK_KEY", { infer: true });
    if (!key) throw apiError(503, "webhook_disabled", "Chưa bật webhook Sepay.");
    const given = /^Apikey\s+(.+)$/i.exec(authorization?.trim() ?? "")?.[1] ?? "";
    if (!timingSafeEqual(digest(given), digest(key))) {
      throw apiError(401, "unauthorized", "Khoá webhook không hợp lệ.");
    }
    const parsed = payload.safeParse(body);
    if (!parsed.success) throw apiError(400, "payload_invalid", "Nội dung webhook không hợp lệ.");
    const data = parsed.data;
    // Chỉ xử lý tiền vào
    if (data.transferType && data.transferType.toLowerCase() !== "in") {
      return { success: true, result: "ignored" };
    }
    const amount = Math.round(data.transferAmount);
    if (!Number.isFinite(amount) || amount <= 0) return { success: true, result: "ignored" };
    const result = await this.transfers.receive({
      provider: "sepay",
      id: data.id,
      amount,
      content: [data.content, data.description].filter(Boolean).join(" "),
      accountNumber: data.accountNumber ?? null,
      raw: body,
    });
    return { success: true, result };
  }
}
