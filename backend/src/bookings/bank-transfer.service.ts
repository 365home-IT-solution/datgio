import { Injectable, Logger } from "@nestjs/common";
import { MembershipService } from "../customers/membership.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { PartnerSubscriptionsService } from "../partners/partner-subscriptions.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingsService } from "./bookings.service.js";
import { CourtPackageOrdersService } from "./court-package-orders.service.js";
import { type TransferProvider, transferRef } from "./payment-transfer.js";

/** Một giao dịch tiền vào từ ngân hàng (webhook đã chuẩn hoá) */
export type BankTransaction = {
  /** Nhà cung cấp; bỏ trống là Pay2S */
  provider?: TransferProvider;
  /** Mã giao dịch của nhà cung cấp, dùng làm khoá chống ghi trùng */
  id: string;
  amount: number;
  content: string;
  accountNumber: string | null;
  raw: unknown;
};

export type TransferResult =
  | "confirmed"
  | "partial"
  | "duplicate"
  | "unmatched"
  | "refund_due"
  | "account_mismatch"
  | "manual_mode"
  | "amount_mismatch"
  | "extra_paid"
  | "package_confirmed"
  | "subscription_confirmed";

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
    private readonly packageOrders: CourtPackageOrdersService,
    private readonly membership: MembershipService,
    private readonly subscriptions: PartnerSubscriptionsService,
    private readonly notify: NotificationsService,
  ) {}

  async receive(tx: BankTransaction): Promise<TransferResult> {
    const ref = transferRef(tx);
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
      // Không phải đơn đặt sân: thử đơn khách mua gói (mã bắt đầu bằng G)
      const bought = await this.packageOrders.receive(tx);
      if (bought) return bought;
      // Rồi phí gói dịch vụ của đối tác (mã SB)
      const subscribed = await this.subscriptions.receive(tx);
      if (subscribed) return subscribed;
      this.logger.log(`Giao dịch ${tx.id} (${tx.amount}) không có mã đơn trong nội dung, bỏ qua`);
      return "unmatched";
    }

    // Như `Partner::bankTransferMode()` của 365sport: chỉ tự xác nhận khi đối tác đã chọn "SePay tự xác nhận" và gói của
    // họ có tính năng đó; còn lại bỏ qua để chủ sân đối chiếu và thu tay
    if (!(await this.autoConfirmAllowed(booking.court_id))) {
      this.logger.log(
        `Giao dịch ${tx.id} của đơn ${booking.code}: đối tác chưa bật tự xác nhận chuyển khoản (chưa chọn hoặc gói chưa có tính năng), bỏ qua`,
      );
      return "manual_mode";
    }

    // Chỉ nhận khi tiền về đúng tài khoản đã hiện cho khách: có tài khoản đối chiếu thì webhook phải gửi kèm số tài khoản
    // và số đó phải khớp (như 365sport, thiếu hoặc khác đều bỏ qua)
    const expected = await this.bookings.bankAccountFor(booking.court_id);
    if (expected && tx.accountNumber !== expected.accountNumber) {
      this.logger.warn(
        `Giao dịch ${tx.id} của đơn ${booking.code} về tài khoản ${tx.accountNumber ?? "(không có)"}, khác tài khoản nhận ${expected.accountNumber}`,
      );
      return "account_mismatch";
    }

    const bookingId = booking.id;
    const result = await this.prisma.$transaction(async (db): Promise<TransferResult> => {
      // Khoá theo mã giao dịch: webhook gửi lại cùng lúc vẫn chỉ ghi một lần
      await db.$executeRaw`select pg_advisory_xact_lock(hashtext(${ref}))`;
      const again = await db.court_booking_payments.findFirst({
        where: { provider_ref: ref },
        select: { id: true },
      });
      if (again) return "duplicate";

      const row = await db.court_bookings.findUniqueOrThrow({ where: { id: bookingId } });
      const now = new Date();
      const paid = Number(row.paid_amount);
      const note = `${(tx.provider ?? "pay2s").toUpperCase()} ${tx.id}: ${tx.content}`;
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

      // Như SePayWebhookController của 365sport: chỉ đơn chờ thanh toán và số tiền khớp TUYỆT ĐỐI mới tự xác nhận; sai số
      // tiền (thiếu hoặc thừa) hoặc đơn đã thanh toán thì bỏ qua để admin đối chiếu và thu tay
      // Khoản phát sinh do khách tự đặt thêm vào đơn đã xác nhận: tiền về đúng phần chênh `total - paid` thì ghi nhận
      const extraDue = Number(row.total_amount) - paid;
      if (row.status === "confirmed" && row.extra_due_at !== null && tx.amount === extraDue) {
        await db.court_booking_payments.create({
          data: {
            booking_id: row.id,
            kind: "payment",
            method: "bank_transfer",
            amount: tx.amount,
            status: "paid",
            provider_ref: ref,
            note: note.slice(0, 255),
            raw,
            paid_at: now,
            created_at: now,
            updated_at: now,
          },
        });
        await db.court_bookings.update({
          where: { id: row.id },
          data: { paid_amount: paid + tx.amount, extra_due_at: null, updated_at: now },
        });
        return "extra_paid";
      }
      const due = Number(row.deposit_amount) - paid;
      if (row.status !== "pending" || tx.amount !== due) return "amount_mismatch";
      const apply = tx.amount;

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
      const nowPaid = paid + apply;
      const confirm = nowPaid >= Number(row.deposit_amount);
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
    if (result === "confirmed") {
      await this.membership.onBookingPaid(bookingId);
      await this.notify.bookingEvent(bookingId, "paid");
    } else if (result === "extra_paid") {
      await this.notify.bookingEvent(bookingId, "extra_paid", { amount: tx.amount });
    } else if (result === "refund_due") {
      await this.notify.bookingEvent(bookingId, "late_payment", { amount: tx.amount });
    }
    return result;
  }

  /**
   * Sân có được tự xác nhận chuyển khoản không: sân của nền tảng (không có đối tác) luôn được; sân của đối tác cần chọn
   * "SePay tự xác nhận" ở hồ sơ và gói dịch vụ có tính năng `sepay_auto_confirm` (đối tác nền tảng hoặc chưa có gói thì
   * không giới hạn tính năng, như `Partner::hasFeature()`).
   */
  private async autoConfirmAllowed(courtId: bigint): Promise<boolean> {
    const court = await this.prisma.courts.findUnique({
      where: { id: courtId },
      select: { partner_id: true, partners: { select: { payment_method_preference: true } } },
    });
    if (!court?.partner_id) return true;
    if (court.partners?.payment_method_preference !== "bank_transfer_sepay") return false;
    const limits = await this.subscriptions.limitsOf(court.partner_id);
    return limits.all || limits.features.includes("sepay_auto_confirm");
  }

  private async recorded(ref: string): Promise<boolean> {
    const found = await this.prisma.court_booking_payments.findFirst({
      where: { provider_ref: ref },
      select: { id: true },
    });
    return found !== null;
  }
}
