import { createHmac } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { openSecret, sealSecret } from "../common/secret-box.js";
import { IntegrationSettingsService } from "../integrations/integration-settings.service.js";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";

const PURPOSE = "payos-credentials";

export type PayosCredentials = {
  clientId: string;
  apiKey: string;
  checksumKey: string;
  /** Khoá riêng của đối tác hay khoá chung của nền tảng */
  source: "partner" | "platform";
};

export type PayosLink = {
  orderCode: number;
  amount: number;
  checkoutUrl: string;
  qrCode: string | null;
  expiresAt: string | null;
};

/** Khoá PayOS đối tác tự nhập; để trống một khoá thì giữ khoá cũ (như `PaymentSetupService` của 365sport) */
export const payosSetupBody = z.object({
  clientId: z.string().trim().max(255).optional(),
  apiKey: z.string().trim().max(255).optional(),
  checksumKey: z.string().trim().max(255).optional(),
  isActive: z.boolean().default(true),
});
export type PayosSetupInput = z.infer<typeof payosSetupBody>;

/**
 * Chuỗi ký của yêu cầu tạo link thanh toán PayOS: `amount`, `cancelUrl`, `description`, `orderCode`, `returnUrl` xếp theo
 * tên, nối `tên=giá trị` bằng `&` (payos.vn/docs/api).
 */
export const payosCreateSignature = (
  data: {
    amount: number;
    cancelUrl: string;
    description: string;
    orderCode: number;
    returnUrl: string;
  },
  checksumKey: string,
) =>
  createHmac("sha256", checksumKey)
    .update(
      `amount=${data.amount}&cancelUrl=${data.cancelUrl}&description=${data.description}&orderCode=${data.orderCode}&returnUrl=${data.returnUrl}`,
    )
    .digest("hex");

/**
 * PayOS (như `PayOSCredentialResolver` của 365sport): chọn bộ khoá của đúng đối tác sở hữu sân, không có thì dùng khoá chung
 * của nền tảng, rồi tạo link thanh toán cho đơn. Tiền về được ghi nhận qua webhook `/webhooks/payos`.
 */
@Injectable()
export class PayosService {
  private readonly log = new Logger(PayosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly settings: IntegrationSettingsService,
  ) {}

  private get secret() {
    return this.config.get("JWT_SECRET", { infer: true });
  }

  private platform(): PayosCredentials | null {
    const clientId = this.settings.get("PAYOS_CLIENT_ID");
    const apiKey = this.settings.get("PAYOS_API_KEY");
    const checksumKey = this.settings.get("PAYOS_CHECKSUM_KEY");
    return clientId && apiKey && checksumKey
      ? { clientId, apiKey, checksumKey, source: "platform" }
      : null;
  }

  /** Bộ khoá dùng cho một đối tác: khoá riêng đang bật, không thì khoá chung; `null` nếu chưa có khoá nào */
  async credentials(partnerId: string | null): Promise<PayosCredentials | null> {
    if (partnerId) {
      const own = await this.prisma.court_payos_credentials.findUnique({
        where: { partner_id: partnerId },
      });
      if (own?.is_active) {
        const apiKey = openSecret(own.api_key_enc, this.secret, PURPOSE);
        const checksumKey = openSecret(own.checksum_key_enc, this.secret, PURPOSE);
        if (apiKey && checksumKey) {
          return { clientId: own.client_id, apiKey, checksumKey, source: "partner" };
        }
        this.log.warn(`Không giải mã được khoá PayOS của đối tác ${partnerId}`);
      }
    }
    return this.platform();
  }

  async available(partnerId: string | null): Promise<boolean> {
    return (await this.credentials(partnerId)) !== null;
  }

  /** Khoá ký webhook của một mã đơn PayOS: khoá của đối tác đã tạo link đó, không có link thì khoá chung (webhook cũ) */
  async checksumKeyForOrderCode(orderCode: bigint | null): Promise<string | null> {
    if (orderCode !== null) {
      const link = await this.prisma.court_payos_links.findUnique({
        where: { order_code: orderCode },
        select: { partner_id: true },
      });
      if (link) return (await this.credentials(link.partner_id))?.checksumKey ?? null;
    }
    return this.platform()?.checksumKey ?? null;
  }

  /** Tạo (hoặc dùng lại link còn hạn cùng số tiền) để khách thanh toán một đơn qua PayOS */
  async linkForBooking(
    booking: { id: bigint; code: string; partnerId: string | null },
    amount: number,
    dueBy: Date | null,
  ): Promise<PayosLink> {
    const creds = await this.credentials(booking.partnerId);
    if (!creds) {
      throw apiError(409, "payos_unavailable", "Đơn này chưa bật thanh toán PayOS.");
    }
    const now = Date.now();
    const reusable = await this.prisma.court_payos_links.findFirst({
      where: {
        booking_id: booking.id,
        status: "pending",
        amount,
        checkout_url: { not: null },
        expires_at: { gt: new Date(now + 60_000) },
      },
      orderBy: { id: "desc" },
    });
    if (reusable?.checkout_url) {
      return {
        orderCode: Number(reusable.order_code),
        amount,
        checkoutUrl: reusable.checkout_url,
        qrCode: reusable.qr_code,
        expiresAt: reusable.expires_at?.toISOString() ?? null,
      };
    }

    // Hạn link theo hạn thanh toán của đơn, tối thiểu 5 phút để khách kịp trả
    const expiresAt = new Date(Math.max(dueBy?.getTime() ?? now + 15 * 60_000, now + 5 * 60_000));
    const orderCode = now * 1000 + Math.floor(Math.random() * 1000);
    // Như 365sport: PayOS đưa khách về trang kết quả riêng (thành công / huỷ), không về thẳng trang tài khoản
    const site = new URL(this.settings.get("PAYOS_RETURN_URL") ?? "http://localhost:3000/account/");
    const body = {
      orderCode,
      amount,
      description: booking.code,
      cancelUrl: new URL("/payment/cancel/", site).toString(),
      returnUrl: new URL("/payment/success/", site).toString(),
      expiredAt: Math.floor(expiresAt.getTime() / 1000),
    };
    const data = await this.request(creds, {
      ...body,
      signature: payosCreateSignature(body, creds.checksumKey),
    });
    const link = await this.prisma.court_payos_links.create({
      data: {
        booking_id: booking.id,
        partner_id: creds.source === "partner" ? booking.partnerId : null,
        order_code: BigInt(orderCode),
        amount,
        payment_link_id: data.paymentLinkId ?? null,
        checkout_url: data.checkoutUrl,
        qr_code: data.qrCode ?? null,
        expires_at: expiresAt,
      },
    });
    return {
      orderCode: Number(link.order_code),
      amount,
      checkoutUrl: data.checkoutUrl,
      qrCode: data.qrCode ?? null,
      expiresAt: expiresAt.toISOString(),
    };
  }

  private async request(creds: PayosCredentials, body: object) {
    const base = this.config.get("PAYOS_API_URL", { infer: true });
    let res: Response;
    try {
      res = await fetch(`${base}/v2/payment-requests`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-client-id": creds.clientId,
          "x-api-key": creds.apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.log.warn(`Không gọi được PayOS: ${(error as Error).message}`);
      throw apiError(502, "payos_error", "Không kết nối được PayOS. Vui lòng thử lại.");
    }
    const json = (await res.json().catch(() => null)) as {
      code?: string;
      desc?: string;
      data?: { checkoutUrl?: string; qrCode?: string; paymentLinkId?: string } | null;
    } | null;
    if (!res.ok || json?.code !== "00" || !json.data?.checkoutUrl) {
      this.log.warn(`PayOS từ chối tạo link: ${json?.code ?? res.status} ${json?.desc ?? ""}`);
      throw apiError(
        502,
        "payos_error",
        `PayOS không tạo được link thanh toán${json?.desc ? ` (${json.desc})` : ""}.`,
      );
    }
    return {
      checkoutUrl: json.data.checkoutUrl,
      qrCode: json.data.qrCode,
      paymentLinkId: json.data.paymentLinkId,
    };
  }

  /** Link đã thanh toán xong (webhook thành công): đánh dấu để không dùng lại */
  async markPaid(orderCode: bigint): Promise<void> {
    await this.prisma.court_payos_links.updateMany({
      where: { order_code: orderCode, status: "pending" },
      data: { status: "paid", paid_at: new Date() },
    });
  }

  /* ---------- Đối tác tự thiết lập khoá PayOS ---------- */

  /** Trạng thái thiết lập; không bao giờ trả khoá bí mật, chỉ gợi ý 4 ký tự cuối của Client ID */
  async setupOf(partnerId: string) {
    const row = await this.prisma.court_payos_credentials.findUnique({
      where: { partner_id: partnerId },
    });
    return {
      configured: row !== null,
      isActive: row?.is_active ?? false,
      clientIdHint: row ? `••••${row.client_id.slice(-4)}` : null,
      platformFallback: this.platform() !== null,
    };
  }

  /**
   * Cho admin: như `setupOf` kèm lúc cập nhật khoá và tình hình nhận tiền qua PayOS của đối tác. PayOS báo tiền về bằng webhook,
   * nên lần thanh toán thành công gần nhất cho biết khoá và webhook đang chạy.
   */
  async adminSetupOf(partnerId: string) {
    const partner = await this.prisma.partners.findFirst({
      where: { id: partnerId, deleted_at: null },
      select: { id: true },
    });
    if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    const [base, row, last, paid, pending] = await Promise.all([
      this.setupOf(partnerId),
      this.prisma.court_payos_credentials.findUnique({
        where: { partner_id: partnerId },
        select: { updated_at: true },
      }),
      this.prisma.court_payos_links.findFirst({
        where: { partner_id: partnerId, status: "paid" },
        orderBy: { paid_at: "desc" },
        select: { paid_at: true },
      }),
      this.prisma.court_payos_links.count({ where: { partner_id: partnerId, status: "paid" } }),
      this.prisma.court_payos_links.count({ where: { partner_id: partnerId, status: "pending" } }),
    ]);
    return {
      ...base,
      updatedAt: row?.updated_at.toISOString() ?? null,
      lastPaidAt: last?.paid_at?.toISOString() ?? null,
      paidLinks: paid,
      pendingLinks: pending,
    };
  }

  async saveSetup(partnerId: string, input: PayosSetupInput) {
    const row = await this.prisma.court_payos_credentials.findUnique({
      where: { partner_id: partnerId },
    });
    const clientId = input.clientId || row?.client_id;
    const apiKey = input.apiKey ? sealSecret(input.apiKey, this.secret, PURPOSE) : row?.api_key_enc;
    const checksumKey = input.checksumKey
      ? sealSecret(input.checksumKey, this.secret, PURPOSE)
      : row?.checksum_key_enc;
    if (!clientId || !apiKey || !checksumKey) {
      throw apiError(
        400,
        "payos_incomplete",
        "Nhập đủ Client ID, API Key và Checksum Key của PayOS.",
      );
    }
    const now = new Date();
    await this.prisma.court_payos_credentials.upsert({
      where: { partner_id: partnerId },
      create: {
        partner_id: partnerId,
        client_id: clientId,
        api_key_enc: apiKey,
        checksum_key_enc: checksumKey,
        is_active: input.isActive,
        created_at: now,
        updated_at: now,
      },
      update: {
        client_id: clientId,
        api_key_enc: apiKey,
        checksum_key_enc: checksumKey,
        is_active: input.isActive,
        updated_at: now,
      },
    });
    return this.setupOf(partnerId);
  }

  async removeSetup(partnerId: string) {
    await this.prisma.court_payos_credentials.deleteMany({ where: { partner_id: partnerId } });
    return this.setupOf(partnerId);
  }
}
