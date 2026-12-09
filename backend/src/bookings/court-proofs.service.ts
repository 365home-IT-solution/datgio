import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingsService } from "./bookings.service.js";

/** Tải biên lai thì hạn giữ chỗ được kéo dài ít nhất tới chừng này để admin kịp duyệt (như `now()->addHours(2)` của 365sport) */
export const PROOF_HOLD_HOURS = 2;

type BookingRef = { id: bigint; status: string; expires_at: Date | null };

/**
 * Biên lai chuyển khoản (như `uploadPaymentProof`, `approveBankTransfer` và `rejectBankTransfer` của 365sport): khách tải ảnh
 * biên lai cho đơn chờ thanh toán, đơn chuyển sang "chờ duyệt"; admin xem ảnh rồi duyệt (ghi nhận tiền và xác nhận đơn) hoặc từ
 * chối (khách tải ảnh khác, đơn không bị huỷ). Khách được báo bằng thông báo trong ứng dụng.
 */
@Injectable()
export class CourtProofsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PrivateFilesService,
    private readonly bookings: BookingsService,
  ) {}

  /** Lưu ảnh và đánh dấu đơn chờ duyệt; chỉ đơn đang chờ thanh toán nhận biên lai */
  async upload(row: BookingRef, file: { buffer: Buffer; size: number } | undefined) {
    if (row.status !== "pending") {
      throw apiError(422, "booking_not_pending", "Đơn này không ở trạng thái chờ chuyển khoản.");
    }
    const { path } = await this.files.saveProof(file);
    const hold = new Date(Date.now() + PROOF_HOLD_HOURS * 3_600_000);
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: {
        payment_proof: path,
        bank_transfer_status: "pending",
        proof_uploaded_at: new Date(),
        // Kéo dài hạn giữ chỗ cho tới khi admin duyệt, không rút ngắn hạn đang có
        ...(!row.expires_at || row.expires_at < hold ? { expires_at: hold } : {}),
        updated_at: new Date(),
      },
    });
    return { bankTransferStatus: "pending" as const };
  }

  private async pendingProof(id: number) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        code: true,
        status: true,
        customer_id: true,
        buyer_phone: true,
        bank_transfer_status: true,
        total_amount: true,
        deposit_amount: true,
        paid_amount: true,
      },
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (row.bank_transfer_status !== "pending") {
      throw apiError(422, "proof_not_pending", "Đơn này không có biên lai chờ duyệt.");
    }
    return row;
  }

  private async notify(
    row: { id: bigint; customer_id: string | null; buyer_phone: string },
    kind: string,
    title: string,
    body: string,
  ) {
    try {
      await this.prisma.court_booking_notifications.create({
        data: {
          booking_id: row.id,
          customer_id: row.customer_id,
          buyer_phone: row.buyer_phone,
          kind,
          title,
          body,
        },
      });
    } catch {
      // Bỏ qua: việc duyệt hoặc từ chối đã lưu
    }
  }

  /**
   * Duyệt biên lai: ghi nhận khoản chuyển khoản còn thiếu (phần cọc của đơn chờ, hết cọc thì phần còn lại) và xác nhận đơn như
   * thu tiền thường. Số tiền thực nhận do admin đối chiếu với ảnh trước khi duyệt.
   */
  async approve(user: AuthUser, id: number) {
    const row = await this.pendingProof(id);
    if (row.status === "cancelled") {
      throw apiError(409, "already_cancelled", "Đơn đã huỷ, không duyệt được.");
    }
    const paid = Number(row.paid_amount);
    const deposit = Number(row.deposit_amount) - paid;
    const amount =
      row.status === "pending" && deposit > 0 ? deposit : Number(row.total_amount) - paid;
    if (amount > 0) {
      await this.bookings.adminCollect(user, id, {
        amount,
        method: "bank_transfer",
        note: "Duyệt biên lai chuyển khoản",
      });
    }
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: { bank_transfer_status: "approved", updated_at: new Date() },
    });
    await this.notify(
      row,
      "proof_approved",
      "Đã xác nhận chuyển khoản",
      `Đơn ${row.code} đã được xác nhận thanh toán. Cảm ơn bạn.`,
    );
    return this.bookings.byId(row.id);
  }

  /** Từ chối biên lai chưa hợp lệ: khách tải ảnh khác, đơn không bị huỷ (còn hạn giữ chỗ) */
  async reject(id: number, reason: string | null) {
    const row = await this.pendingProof(id);
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: { bank_transfer_status: "rejected", updated_at: new Date() },
    });
    await this.notify(
      row,
      "proof_rejected",
      "Biên lai chưa hợp lệ",
      `Đơn ${row.code}: ${reason?.trim() || "ảnh biên lai chưa hợp lệ"}. Vui lòng tải lại ảnh biên lai.`,
    );
    return this.bookings.byId(row.id);
  }
}
