import { createHmac, timingSafeEqual } from "node:crypto";
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { z } from "zod";
import { Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { BankTransferService } from "./bank-transfer.service.js";
import { PayosService } from "./payos.service.js";

const payload = z.object({
  code: z.string().optional(),
  success: z.boolean().optional(),
  data: z.record(z.string(), z.unknown()),
  signature: z.string().min(1),
});

/**
 * Chuỗi cần ký của PayOS: các trường của `data` xếp theo tên, nối `tên=giá trị` bằng `&`; giá trị rỗng hoặc null thành chuỗi
 * rỗng (payos.vn/docs/du-lieu-tra-ve/webhook).
 */
export function payosSigningString(data: Record<string, unknown>): string {
  return Object.keys(data)
    .sort()
    .map((key) => {
      const value = data[key];
      return `${key}=${value === null || value === undefined || value === "undefined" || value === "null" ? "" : String(value)}`;
    })
    .join("&");
}

export const payosSignature = (data: Record<string, unknown>, checksumKey: string) =>
  createHmac("sha256", checksumKey).update(payosSigningString(data)).digest("hex");

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/**
 * Webhook PayOS: tiền chuyển khoản về kênh thanh toán thì tự ghi nhận vào đơn theo mã đơn trong nội dung, cùng luồng với
 * Pay2S và Sepay. Xác thực bằng chữ ký HMAC SHA256 của `data` với checksum key (`PAYOS_CHECKSUM_KEY`); chưa đặt khoá thì
 * tắt. Chỉ ghi nhận giao dịch thành công (mã "00").
 */
@ApiTags("webhooks")
@Controller("webhooks")
export class PayosWebhookController {
  constructor(
    private readonly transfers: BankTransferService,
    private readonly config: ConfigService<Env, true>,
    private readonly payos: PayosService,
  ) {}

  @Public()
  @SkipThrottle()
  @HttpCode(200)
  @Post("payos")
  @ApiOperation({ summary: "Webhook PayOS: tự xác nhận đơn khi tiền chuyển khoản về" })
  async receive(@Body() body: unknown) {
    const parsed = payload.safeParse(body);
    if (!parsed.success) throw apiError(400, "payload_invalid", "Nội dung webhook không hợp lệ.");
    const { data, signature } = parsed.data;
    // Khoá ký theo link đã tạo (khoá riêng của đối tác hoặc khoá chung); không có link thì dùng khoá chung như trước
    const rawCode = Number(data.orderCode);
    const link = Number.isSafeInteger(rawCode) && rawCode > 0 ? BigInt(rawCode) : null;
    const key = await this.payos.checksumKeyForOrderCode(link);
    if (!key) throw apiError(503, "webhook_disabled", "Chưa bật webhook PayOS.");

    const expected = Buffer.from(payosSignature(data, key));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw apiError(401, "unauthorized", "Chữ ký webhook không hợp lệ.");
    }
    // Lần PayOS xác nhận địa chỉ webhook gửi dữ liệu mẫu; thành công nhưng không phải giao dịch thật
    if (parsed.data.code !== "00" || str(data.code) !== "00") {
      return { success: true, result: "ignored" };
    }
    const amount = Math.round(Number(data.amount));
    const id = str(data.reference) || str(data.paymentLinkId) || str(data.orderCode);
    if (!id || !Number.isFinite(amount) || amount <= 0) {
      return { success: true, result: "ignored" };
    }
    // Giao dịch của link do hệ thống tạo (đã xác thực chữ ký theo link) thì không đối chiếu số tài khoản: tiền về kênh PayOS
    // chứ không về tài khoản VietQR của sân
    const result = await this.transfers.receive({
      provider: "payos",
      id,
      amount,
      content: str(data.description),
      accountNumber: link === null ? str(data.accountNumber) || null : null,
      raw: body,
    });
    if (link !== null && (result === "confirmed" || result === "extra_paid")) {
      await this.payos.markPaid(link);
    }
    return { success: true, result };
  }
}
