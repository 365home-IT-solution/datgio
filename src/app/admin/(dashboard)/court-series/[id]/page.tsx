import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtSeriesCancel } from "@/features/admin/components/court-series-cancel";
import { StatusPill } from "@/features/admin/components/list-ui";
import { COURT_BOOKING_STATUS, formatDay, formatRange } from "@/features/admin/court-booking";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { WEEKDAY_LABELS } from "@/features/admin/price-table";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Chi tiết đặt định kỳ" };

const CARD = "rounded-3xl bg-background p-5";

/** Chi tiết một chuỗi đặt định kỳ: người đặt, lịch lặp, các buổi (mỗi buổi là một đơn) và huỷ cả chuỗi */
export default async function CourtSeriesDetailPage({
  params,
}: PageProps<"/admin/court-series/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const series = await loadAdmin((api, token) => api.courtSeries(token, id));
  const bookings = series.bookings ?? [];
  const cancelled = series.cancelledAt !== null;
  const running = !cancelled && series.counts.upcoming > 0;
  const collected = bookings
    .filter((booking) => booking.status !== "cancelled")
    .reduce((sum, booking) => sum + booking.paidAmount, 0);
  const total = bookings
    .filter((booking) => booking.status !== "cancelled")
    .reduce((sum, booking) => sum + booking.totalAmount, 0);

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            prefetch={false}
            href={routes.adminCourtSeries}
            aria-label="Về danh sách đặt định kỳ"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">Chuỗi định kỳ #{series.id}</h1>
            <p className="truncate text-sm text-muted-foreground">
              {series.court.name} · {series.unit.name} · {WEEKDAY_LABELS[series.weekday - 1]}{" "}
              {formatRange(series.startMinute, series.endMinute)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <StatusPill tone={cancelled ? "bad" : running ? "good" : "neutral"}>
            {cancelled ? "Đã huỷ" : running ? "Đang chạy" : "Đã xong"}
          </StatusPill>
          {!cancelled && series.counts.upcoming > 0 && (
            <CourtSeriesCancel id={series.id} upcoming={series.counts.upcoming} />
          )}
        </div>
      </section>

      <div className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={CARD} aria-labelledby="sessions-heading">
          <h2 id="sessions-heading" className="text-base font-semibold">
            Các buổi
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {series.counts.total} buổi, còn {series.counts.upcoming} sắp tới
            </span>
          </h2>
          <ul className="mt-3 flex flex-col divide-y">
            {bookings.map((booking) => {
              const stage = COURT_BOOKING_STATUS[booking.status];
              return (
                <li key={booking.id}>
                  <Link
                    prefetch={false}
                    href={routes.adminCourtBooking(booking.id)}
                    className="flex items-center gap-3 py-3 hover:bg-muted/50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium tabular-nums">
                        {formatDay(booking.date)} ·{" "}
                        {formatRange(booking.startMinute, booking.endMinute)}
                      </span>
                      <span className="block text-xs text-muted-foreground">{booking.code}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm tabular-nums">
                      {formatMoney(booking.totalAmount)}
                      <span className="block text-xs text-muted-foreground">
                        đã thu {formatMoney(booking.paidAmount)}
                      </span>
                    </span>
                    <StatusPill tone={stage?.tone ?? "neutral"}>
                      {stage?.label ?? booking.status}
                    </StatusPill>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
          <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
            <p className="text-xs tracking-wide uppercase opacity-80">Tổng các buổi còn hiệu lực</p>
            <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
              {formatMoney(total)}
            </p>
            <p className="mt-4 text-sm opacity-90">
              Đã thu {formatMoney(collected)}, còn lại {formatMoney(Math.max(0, total - collected))}
            </p>
          </section>
          <section className={CARD} aria-labelledby="buyer-heading">
            <h2 id="buyer-heading" className="text-base font-semibold">
              Người đặt
            </h2>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Họ tên</dt>
                <dd className="mt-0.5 font-medium">{series.buyer.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Số điện thoại</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {formatPhone(series.buyer.phone)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Từ ngày đến ngày</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {formatDay(series.dateFrom)} đến {formatDay(series.dateTo)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tạo lúc</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {formatDateTime(series.createdAt)}
                </dd>
              </div>
            </dl>
            {series.note && (
              <p className="mt-4 rounded-2xl bg-muted p-4 text-sm">
                <span className="mb-1 block text-xs text-muted-foreground">Ghi chú</span>
                {series.note}
              </p>
            )}
            {cancelled && (
              <p className="mt-4 rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
                Đã huỷ {formatDateTime(series.cancelledAt)}
                {series.cancelReason ? `: ${series.cancelReason}` : ""}
              </p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
