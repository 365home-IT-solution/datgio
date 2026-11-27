import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingsService } from "./bookings.service.js";

/** Một giao dịch tiền vào từ ngân hàng (webhook Pay2S đã chuẩn hoá) */
export type BankTransaction = {
  /** Mã giao dịch của nhà cung cấp, dùng làm khoá chống ghi trùng */
  id: string;
  amount: number;
  content: string;
  accountNumber: string | null;
  raw: unknown;
};

export type TransferResult =
  "confirmed" | "partial" | "duplicate" | "unmatched" | "refund_due" | "account_mismatch";

/** Bảng chữ cái của mã đơn (bỏ ký tự dễ nhầm), khớp `CODE_ALPHABET` trong BookingsService */
const CODE_PATTERN = /S\d{6}[2-9A-HJ-NP-Z]{5}/g;

/**
 * Mã đơn trong nội dung chuyển khoản: ngân hàng có thể đổi hoa thường, chèn khoảng trắng hoặc ký tự lạ nên bỏ hết ký
 * tự không phải chữ và số trước khi tìm.
 */
export function extractCodes(content: string): string[] {
  const clean = content.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return [...new Set(clean.match(CODE_PATTERN) ?? [])];
}

/**
 * Tự ghi nhận tiền chuyển khoản vào đơn đặt sân khi ngân hàng báo có (webhook Pay2S): tìm mã đơn trong nội dung, cộng
 * tiền, đủ cọc thì đơn chờ thanh toán chuyển thành đã xác nhận. Mỗi giao dịch chỉ ghi một lần (theo mã giao dịch).
 * Tiền thừa hoặc tiền về sau khi đơn đã huỷ được ghi thành khoản hoàn tiền chờ xử lý để admin trả lại khách.
 */
@Injectable()
export class BankTransferService {
  private readonly logger = new Logger(BankTransferService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
  ) {}

  async receive(tx: BankTransaction): Promise<TransferResult> {
    const ref = `pay2s:${tx.id}`;
    if (await this.recorded(ref)) return "duplicate";

    await this.bookings.sweepExpired();
    let booking: { id: bigint; code: string; court_id: bigint } | null = null;
    for (const code of extractCodes(tx.content)) {
      booking = await this.prisma.court_bookings.findUnique({
        where: { code },
        select: { id: true, code: true, court_id: true },
      });
      if (booking) break;
    }
    if (!booking) {
      this.logger.log(`Giao dịch ${tx.id} (${tx.amount}) không có mã đơn trong nội dung, bỏ qua`);
      return "unmatched";
    }

    // Chỉ nhận khi tiền về đúng tài khoản đã hiện cho khách (nếu có cấu hình để đối chiếu)
    const expected = await this.bookings.bankAccountFor(booking.court_id);
    if (expected && tx.accountNumber && tx.accountNumber !== expected.accountNumber) {
      this.logger.warn(
        `Giao dịch ${tx.id} của đơn ${booking.code} về tài khoản ${tx.accountNumber}, khác tài khoản nhận ${expected.accountNumber}`,
      );
      return "account_mismatch";
    }

    const bookingId = booking.id;
    return this.prisma.$transaction(async (db): Promise<TransferResult> => {
      // Khoá theo mã giao dịch: webhook gửi lại cùng lúc vẫn chỉ ghi một lần
      await db.$executeRaw`select pg_advisory_xact_lock(hashtext(${ref}))`;
      const again = await db.court_booking_payments.findFirst({
        where: { provider_ref: ref },
        select: { id: true },
      });
      if (again) return "duplicate";

      const row = await db.court_bookings.findUniqueOrThrow({ where: { id: bookingId } });
      const now = new Date();
      const total = Number(row.total_amount);
      const paid = Number(row.paid_amount);
      const note = `Pay2S ${tx.id}: ${tx.content}`;
      const raw = tx.raw as object;
      const refund = (amount: number, reason: string, key: string) =>
        db.court_booking_payments.create({
          data: {
            booking_id: row.id,
            kind: "refund",
            method: "bank_transfer",
            amount,
            status: "pending",
            provider_ref: key,
            note: `${reason} ${note}`.slice(0, 255),
            raw,
            created_at: now,
            updated_at: now,
          },
        });

      if (row.status === "cancelled") {
        await refund(tx.amount, "Tiền về sau khi đơn đã huỷ, cần hoàn lại khách.", ref);
        return "refund_due";
      }

      const apply = Math.min(tx.amount, Math.max(0, total - paid));
      if (apply === 0) {
        await refund(tx.amount, "Đơn đã thanh toán đủ, tiền chuyển thừa cần hoàn lại khách.", ref);
        return "refund_due";
      }

      await db.court_booking_payments.create({
        data: {
          booking_id: row.id,
          kind: "payment",
          method: "bank_transfer",
          amount: apply,
          status: "paid",
          provider_ref: ref,
          note: note.slice(0, 255),
          raw,
          paid_at: now,
          created_at: now,
          updated_at: now,
        },
      });
      if (tx.amount > apply) {
        // Phần thừa dùng khoá riêng để không trùng với khoản thu ở trên
        await refund(tx.amount - apply, "Chuyển thừa cần hoàn lại khách.", `${ref}:excess`);
      }
      const nowPaid = paid + apply;
      const confirm = row.status === "pending" && nowPaid >= Number(row.deposit_amount);
      await db.court_bookings.update({
        where: { id: row.id },
        data: {
          paid_amount: nowPaid,
          ...(confirm && { status: "confirmed", expires_at: null }),
          updated_at: now,
        },
      });
      return confirm ? "confirmed" : "partial";
    });
  }

  private async recorded(ref: string): Promise<boolean> {
    const found = await this.prisma.court_booking_payments.findFirst({
      where: { provider_ref: ref },
      select: { id: true },
    });
    return found !== null;
  }
}
