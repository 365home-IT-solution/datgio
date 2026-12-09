import Image from "next/image";
import { CopyButton } from "@/components/site/copy-button";
import { CourtBookingPayos } from "@/features/admin/components/court-booking-payos";
import { formatMoney } from "@/features/admin/format";
import type { CourtBookingTransfer } from "@/types/admin";

/**
 * Mã VietQR để thu tiền ngay ở trang chi tiết đơn: số tiền và nội dung (mã đơn) đã điền sẵn, khách quét bằng ứng dụng ngân hàng;
 * tiền về đúng số thì webhook tự xác nhận đơn. Số tiền là phần cọc còn thiếu (đơn chờ) hoặc phần phát sinh (đơn đã xác nhận).
 */
export function CourtBookingQr({
  transfer,
  bookingId,
}: {
  transfer: CourtBookingTransfer;
  bookingId: number;
}) {
  const rows: [string, string, string?][] = [
    ["Ngân hàng", transfer.bankName ?? transfer.bankBin],
    ["Số tài khoản", transfer.accountNumber, transfer.accountNumber],
    ["Chủ tài khoản", transfer.accountHolder],
    ["Số tiền", formatMoney(transfer.amount), String(transfer.amount)],
    ["Nội dung", transfer.content, transfer.content],
  ];
  if (!transfer.qrUrl) return <CourtBookingPayos bookingId={bookingId} amount={transfer.amount} />;
  return (
    <div className="flex flex-col items-center gap-4">
      <Image
        src={transfer.qrUrl}
        alt={`Mã VietQR đơn ${transfer.content}, số tiền ${formatMoney(transfer.amount)}`}
        width={220}
        height={220}
        unoptimized
        className="size-[220px] rounded-2xl border bg-white"
      />
      <dl className="w-full space-y-2 text-sm">
        {rows.map(([label, value, copy]) => (
          <div key={label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">{value}</span>
              {copy && <CopyButton value={copy} label={label.toLowerCase()} />}
            </dd>
          </div>
        ))}
      </dl>
      {transfer.payos && <CourtBookingPayos bookingId={bookingId} amount={transfer.amount} />}
    </div>
  );
}
