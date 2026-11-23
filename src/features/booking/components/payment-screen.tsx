"use client";

import { Clock, QrCode } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  bookingPhase,
  formatCountdown,
  holdDeadline,
  HOLD_MINUTES,
  type BookingOrder,
} from "@/features/booking/booking-order";
import { setBookingStatus, useBookingOrder } from "@/features/booking/booking-order-store";
import {
  BOOKING_CARD,
  BookingNotFound,
  BookingPageShell,
  BookingPageSkeleton,
} from "@/features/booking/components/booking-page-shell";
import { BookingReceipt } from "@/features/booking/components/booking-receipt";
import { formatVnd } from "@/features/search/listing";
import { useNowSeconds } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

const PRIMARY = "h-12 rounded-xl px-6 text-base font-semibold";

const TRANSFER_STEPS = [
  "Mở ứng dụng ngân hàng hoặc ví điện tử, chọn Quét mã QR.",
  "Kiểm tra đúng số tiền và nội dung chuyển khoản bên cạnh.",
  "Xác nhận chuyển khoản, rồi bấm “Tôi đã thanh toán”.",
];

/**
 * Trang thanh toán của đơn: đếm ngược thời gian giữ phòng 15 phút, mã QR chuyển khoản, số tiền và
 * nội dung chuyển khoản (sao chép được), thẻ tóm tắt đơn.
 * Chưa có cổng thanh toán: không có mã QR thật, "Tôi đã thanh toán" chỉ chuyển đơn mẫu sang
 * "Đã thanh toán" để xem trang thành công, giao diện ghi rõ điều đó.
 */
export function PaymentScreen({ bookingId }: { bookingId: string }) {
  const order = useBookingOrder(bookingId);
  const now = useNowSeconds();
  const router = useRouter();

  if (order === undefined || now === null) return <BookingPageSkeleton />;
  if (order === null) return <BookingNotFound id={bookingId} />;

  if (order.status === "paid") {
    return (
      <BookingPageShell
        title="Đơn đã thanh toán"
        backHref={order.room.href}
        backLabel="Quay lại trang phòng"
        aside={<BookingReceipt order={order} phase={bookingPhase(order, now)} />}
      >
        <div className={BOOKING_CARD}>
          <p className="text-muted-foreground">Đơn {order.id} đã được thanh toán.</p>
          <Button asChild className={cn(PRIMARY, "mt-6")}>
            <Link href={routes.booking(order.id)}>Xem đơn đặt phòng</Link>
          </Button>
        </div>
      </BookingPageShell>
    );
  }

  const secondsLeft = Math.max(0, Math.round((holdDeadline(order) - now) / 1000));
  const expired = secondsLeft === 0;

  const confirmPaid = () => {
    setBookingStatus(order.id, "paid");
    router.push(routes.booking(order.id));
  };

  return (
    <BookingPageShell
      title="Thanh toán"
      backHref={order.room.href}
      backLabel="Quay lại trang phòng"
      aside={<BookingReceipt order={order} phase={bookingPhase(order, now)} />}
    >
      <HoldTimer secondsLeft={secondsLeft} roomHref={order.room.href} />

      <section aria-labelledby="pay-heading" className={cn(BOOKING_CARD, expired && "opacity-50")}>
        <h2 id="pay-heading" className="text-lg font-semibold">
          Quét mã QR để thanh toán
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Chuyển khoản qua ứng dụng ngân hàng, hệ thống tự xác nhận khi nhận được tiền.
        </p>

        <div className="mt-6 grid gap-6 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="mx-auto flex size-[200px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/40 p-4 text-center">
            <QrCode aria-hidden className="size-14 text-muted-foreground" strokeWidth={1.25} />
            <p className="text-xs text-muted-foreground">
              Mã QR hiện ở đây khi website nối cổng thanh toán
            </p>
          </div>
          <TransferDetails order={order} />
        </div>

        <ol className="mt-8 space-y-3 border-t pt-6">
          {TRANSFER_STEPS.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                {index + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="link"
            asChild
            className="h-auto justify-start p-0 text-base font-medium text-foreground underline max-sm:order-2 max-sm:justify-center"
          >
            <Link href={order.room.href}>Huỷ và chọn lại</Link>
          </Button>
          <Button type="button" disabled={expired} onClick={confirmPaid} className={PRIMARY}>
            Tôi đã thanh toán
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground sm:text-right">
          Dữ liệu mẫu: chưa kiểm tra giao dịch thật, bấm để xem trang đặt phòng thành công.
        </p>
      </section>
    </BookingPageShell>
  );
}

/** Đếm ngược thời gian giữ phòng + thanh tiến độ; hết giờ thì báo và mời đặt lại. */
function HoldTimer({ secondsLeft, roomHref }: { secondsLeft: number; roomHref: string }) {
  const total = HOLD_MINUTES * 60;
  if (secondsLeft === 0) {
    return (
      <div role="alert" className={cn(BOOKING_CARD, "border border-destructive/30")}>
        <p className="text-lg font-semibold">Hết thời gian giữ phòng</p>
        <p className="mt-1 text-muted-foreground">
          Phòng chỉ được giữ {HOLD_MINUTES} phút chờ thanh toán. Khung giờ có thể đã có người khác
          đặt, hãy chọn lại.
        </p>
        <Button asChild className={cn(PRIMARY, "mt-6")}>
          <Link href={roomHref}>Chọn lại khung giờ</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className={BOOKING_CARD}>
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-3 font-semibold">
          <Clock aria-hidden className="size-6 shrink-0" strokeWidth={1.5} />
          Đang giữ phòng cho bạn
        </p>
        <p
          className="shrink-0 font-mono text-[28px] leading-none font-semibold tabular-nums"
          aria-label={`Còn ${formatCountdown(secondsLeft)} phút`}
        >
          {formatCountdown(secondsLeft)}
        </p>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Hoàn tất thanh toán trong {HOLD_MINUTES} phút để giữ khung giờ đã chọn.
      </p>
      <div aria-hidden className="mt-5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${(secondsLeft / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

/** Số tiền và nội dung chuyển khoản, mỗi dòng có nút sao chép */
function TransferDetails({ order }: { order: BookingOrder }) {
  const rows = [
    {
      label: "Số tiền",
      value: formatVnd(order.price.total),
      copy: String(order.price.total),
      copyLabel: "số tiền",
    },
    { label: "Nội dung chuyển khoản", value: order.id, copy: order.id, copyLabel: "nội dung" },
  ];
  return (
    <div className="self-center rounded-xl border">
      <dl className="divide-y">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{row.label}</dt>
              <dd className="mt-0.5 truncate font-mono text-lg font-semibold tracking-wide">
                {row.value}
              </dd>
            </div>
            <CopyButton value={row.copy} label={row.copyLabel} />
          </div>
        ))}
      </dl>
      <p className="border-t p-4 text-xs text-muted-foreground">
        Ghi đúng nội dung chuyển khoản để hệ thống nhận ra đơn của bạn.
      </p>
    </div>
  );
}
