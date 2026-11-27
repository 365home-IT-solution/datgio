import { createHash, timingSafeEqual } from "node:crypto";
import { Body, Controller, Headers, HttpCode, Logger, Post } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { z } from "zod";
import { Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { type BankTransaction, BankTransferService } from "./bank-transfer.service.js";

const text = z.union([z.string(), z.number()]).transform(String);

/** Giao dịch trong webhook Pay2S (xem "Hướng dẫn tích hợp webhook Pay2S"); trường lạ được bỏ qua */
const transaction = z.object({
  id: text,
  transferAmount: z.union([z.number(), z.string()]).transform(Number),
  content: z.string().default(""),
  accountNumber: text.optional(),
  transferType: z.string().optional(),
});

/** Pay2S gửi `{ transactions: [...] }`; nhận cả một giao dịch đơn lẻ cho chắc */
const payload = z.union([
  z.object({ transactions: z.array(z.unknown()).max(100) }),
  z
    .object({ id: z.unknown() })
    .passthrough()
    .transform((one) => ({ transactions: [one] })),
]);

const OUTGOING = /^(out|debit|withdraw|expense)$/i;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Webhook biến động số dư của Pay2S: khi ngân hàng báo có, tự ghi nhận tiền vào đơn đặt sân theo mã đơn trong nội dung
 * chuyển khoản. Xác thực bằng `Authorization: Bearer <token webhook>` (`PAY2S_WEBHOOK_TOKEN`); chưa đặt token thì tắt.
 */
@ApiTags("webhooks")
@Controller("webhooks")
export class Pay2sWebhookController {
  private readonly logger = new Logger(Pay2sWebhookController.name);

  constructor(
    private readonly transfers: BankTransferService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @SkipThrottle()
  @HttpCode(200)
  @Post("pay2s")
  @ApiOperation({ summary: "Webhook Pay2S: tự xác nhận đơn đặt sân khi tiền chuyển khoản về" })
  async receive(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: unknown,
  ) {
    const token = this.config.get("PAY2S_WEBHOOK_TOKEN", { infer: true });
    if (!token) throw apiError(503, "webhook_disabled", "Chưa bật webhook Pay2S.");
    const given = /^Bearer\s+(.+)$/i.exec(authorization?.trim() ?? "")?.[1] ?? "";
    if (!timingSafeEqual(digest(given), digest(token))) {
      throw apiError(401, "unauthorized", "Token webhook không hợp lệ.");
    }

    const parsed = payload.safeParse(body);
    if (!parsed.success) throw apiError(400, "payload_invalid", "Nội dung webhook không hợp lệ.");

    const results: { id: string; result: string }[] = [];
    for (const item of parsed.data.transactions) {
      const one = transaction.safeParse(item);
      if (!one.success) {
        this.logger.warn("Bỏ qua giao dịch sai định dạng trong webhook Pay2S");
        continue;
      }
      const data = one.data;
      // Chỉ xử lý tiền vào; giá trị `transferType` không được tài liệu liệt kê nên chỉ loại các dạng tiền ra rõ ràng
      if (data.transferType && OUTGOING.test(data.transferType)) continue;
      const amount = Math.round(data.transferAmount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const tx: BankTransaction = {
        id: data.id,
        amount,
        content: data.content,
        accountNumber: data.accountNumber ?? null,
        raw: item,
      };
      results.push({ id: tx.id, result: await this.transfers.receive(tx) });
    }
    return { success: true, message: "Đã nhận giao dịch", results };
  }
}
