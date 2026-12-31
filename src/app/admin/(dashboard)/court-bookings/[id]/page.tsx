import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  COURT_BOOKING_SOURCE,
  COURT_BOOKING_STATUS,
  formatDay,
  formatRange,
  PAYMENT_METHOD,
  nowMinuteVietnam,
  todayVietnam,
} from "@/features/admin/court-booking";
import { CourtBookingExtras } from "@/features/admin/components/court-booking-extras";
import { CourtBookingReschedule } from "@/features/admin/components/court-booking-reschedule";
import { CourtBookingDelete } from "@/features/admin/components/court-booking-delete";
import { CourtBookingProof } from "@/features/admin/components/court-booking-proof";
import { CourtBookingQr } from "@/features/admin/components/court-booking-qr";
import {
  CourtBookingWeatherRefund,
  CourtBookingWeatherReschedule,
} from "@/features/admin/components/court-weather-actions";
import {
  CourtBookingCollect,
  CourtBookingNote,
  CourtBookingStatusActions,
  CourtCancelRequestPanel,
} from "@/features/admin/components/court-booking-actions";
import { CourtBookingEdit } from "@/features/admin/components/court-booking-edit";
import { StatusPill } from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Chi tiết đơn đặt sân" };

const CARD = "rounded-3xl bg-background p-5";

const PAYMENT_STATE: Record<string, string> = {
  pending: "Đang xử lý",
  paid: "Đã thanh toán",
  failed: "Thất bại",
  cancelled: "Đã huỷ",
};

/** Chi tiết một đơn đặt sân: người đặt, khung giờ, thanh toán, thao tác của nhân viên */
export default async function CourtBookingPage({
  params,
}: PageProps<"/admin/court-bookings/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const booking = await loadAdmin((api, token) => api.courtBooking(token, id));

  const stage = COURT_BOOKING_STATUS[booking.status];
  const remaining = Math.max(0, booking.totalAmount - booking.paidAmount);
  const refunds = booking.payments.filter((payment) => payment.kind === "refund");
  const refundPending = refunds
    .filter((payment) => payment.status === "pending")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const refundDone = refunds
    .filter((payment) => payment.status === "paid")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const activeSlots = booking.slots.filter((slot) => slot.status === "active");
  const slots = activeSlots.length > 0 ? activeSlots : booking.slots;
  const open = booking.status === "pending" || booking.status === "confirmed";
  const canCollect = open && remaining > 0;
  const first = [...activeSlots].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute,
  )[0];
  const canReschedule = open && booking.checkedInAt === null && first !== undefined;
  const units = canReschedule
    ? (await loadAdmin((api, token) => api.court(token, booking.court.id))).units.map((unit) => ({
        id: unit.id,
        name: unit.name,
      }))
    : [];
  const weather = open
    ? await loadAdmin((api, token) => api.courtBookingWeather(token, booking.id))
    : null;
  const today = todayVietnam();
  const started =
    first === undefined ||
    first.date < today ||
    (first.date === today && first.startMinute <= nowMinuteVietnam());
  // Mã QR thu tiền: đơn chờ thanh toán hoặc có khoản phát sinh còn hạn
  const transfer = canCollect
    ? await loadAdmin((api, token) => api.courtBookingTransfer(token, booking.id))
    : null;
  const [extras, extraServices, courtUnits] = await Promise.all([
    loadAdmin((api, token) => api.courtBookingExtras(token, booking.id)),
    open ? loadAdmin((api, token) => api.courtBookingServices(token, booking.id)) : [],
    open
      ? units.length > 0
        ? units
        : loadAdmin((api, token) => api.court(token, booking.court.id)).then((court) =>
            court.units.map((unit) => ({ id: unit.id, name: unit.name })),
          )
      : [],
  ]);

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            prefetch={false}
            href={routes.adminCourtBookings}
            aria-label="Về danh sách đặt sân"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">Đơn {booking.code}</h1>
            <p className="truncate text-sm text-muted-foreground">
              {booking.court.name} · {COURT_BOOKING_SOURCE[booking.source]} · tạo{" "}
              {formatDateTime(booking.createdAt)}
              {booking.rescheduleCount > 0 && ` · đã đổi giờ ${booking.rescheduleCount} lần`}
              {booking.weatherResolution === "refund" && " · đã hoàn tiền do thời tiết"}
              {booking.weatherResolution === "reschedule" && " · đã đổi lịch do thời tiết"}
              {booking.seriesId !== null && (
                <>
                  {" · "}
                  <Link
                    prefetch={false}
                    href={routes.adminCourtSeriesDetail(booking.seriesId)}
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    Thuộc chuỗi định kỳ #{booking.seriesId}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-3">
          <StatusPill tone={stage.tone} className="mt-2.5">
            {stage.label}
          </StatusPill>
          {canReschedule && (
            <CourtBookingReschedule
              id={booking.id}
              first={{ date: first.date, startMinute: first.startMinute, unitId: first.unitId }}
              today={today}
            />
          )}
          <CourtBookingEdit
            id={booking.id}
            initial={{
              buyerName: booking.buyer.name,
              buyerPhone: booking.buyer.phone,
              buyerEmail: booking.buyer.email,
              teamName: booking.teamName,
              description: booking.description,
              note: booking.note,
            }}
          />
          <CourtBookingStatusActions
            id={booking.id}
            status={booking.status}
            checkedIn={booking.checkedInAt !== null}
            started={started}
            paidAmount={booking.paidAmount}
            refundPreview={booking.refundPreview}
          />
          <CourtBookingDelete id={booking.id} code={booking.code} paid={booking.paidAmount} />
        </div>
      </section>

      <div className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-4">
          {weather?.eligible && first !== undefined && (
            <section className={CARD} aria-labelledby="weather-heading">
              <h2 id="weather-heading" className="text-base font-semibold">
                Chính sách thời tiết
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Sân ngoài trời, đơn trong hôm nay đến 3 ngày tới. Khi trời mưa không chơi được, hoàn
                tiền 100% cho khách hoặc đổi lịch (có thể thu phí đổi lịch).
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <CourtBookingWeatherRefund id={booking.id} amount={weather.refundAmount} />
                <CourtBookingWeatherReschedule id={booking.id} first={first} today={today} />
              </div>
            </section>
          )}
          {booking.cancelRequest?.status === "pending" && (
            <section className={CARD} aria-labelledby="cancel-request-heading">
              <h2 id="cancel-request-heading" className="text-base font-semibold">
                Khách xin huỷ đơn
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Gửi lúc {formatDateTime(booking.cancelRequest.requestedAt)}
                {booking.cancelRequest.reason ? ` · Lý do: ${booking.cancelRequest.reason}` : ""}
              </p>
              {booking.refundPreview && (
                <p className="mt-3 rounded-2xl bg-muted p-4 text-sm">
                  Nếu chấp nhận ngay bây giờ, khách được hoàn{" "}
                  <strong>{booking.refundPreview.percent}%</strong> số đã thanh toán ={" "}
                  <strong>{formatMoney(booking.refundPreview.amount)}</strong> theo chính sách huỷ
                  của chi nhánh.
                </p>
              )}
              <div className="mt-4">
                <CourtCancelRequestPanel id={booking.id} preview={booking.refundPreview} />
              </div>
            </section>
          )}
          {booking.cancelRequest?.status === "rejected" && booking.status !== "cancelled" && (
            <p className="rounded-3xl bg-background p-5 text-sm">
              Yêu cầu huỷ của khách đã bị từ chối {formatDateTime(booking.cancelRequest.reviewedAt)}
              {booking.cancelRequest.note ? `: ${booking.cancelRequest.note}` : ""}.
            </p>
          )}
          <section className={CARD} aria-labelledby="buyer-heading">
            <h2 id="buyer-heading" className="text-base font-semibold">
              Người đặt
            </h2>
            <dl className="mt-3 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Họ tên</dt>
                <dd className="mt-0.5 text-sm font-medium">{booking.buyer.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Số điện thoại</dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums">{booking.buyer.phone}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-0.5 truncate text-sm font-medium">
                  {booking.buyer.email ?? "—"}
                </dd>
              </div>
            </dl>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Nhận sân</dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums">
                  {booking.checkedInAt ? formatDateTime(booking.checkedInAt) : "Chưa nhận sân"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Trả sân</dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums">
                  {booking.checkedOutAt ? formatDateTime(booking.checkedOutAt) : "Chưa trả sân"}
                </dd>
              </div>
            </dl>
            {booking.teamName && (
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                {booking.teamName && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Đội nhóm</dt>
                    <dd className="mt-0.5 text-sm font-medium">{booking.teamName}</dd>
                  </div>
                )}
              </dl>
            )}
            {booking.description && (
              <p className="mt-4 rounded-2xl bg-muted p-4 text-sm">
                <span className="mb-1 block text-xs text-muted-foreground">Mô tả</span>
                {booking.description}
              </p>
            )}
            {booking.note && (
              <p className="mt-4 rounded-2xl bg-muted p-4 text-sm">
                <span className="mb-1 block text-xs text-muted-foreground">Ghi chú của khách</span>
                {booking.note}
              </p>
            )}
            {booking.status === "cancelled" && (
              <p className="mt-4 rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
                Đã huỷ {formatDateTime(booking.cancelledAt)}
                {booking.cancelReason ? `: ${booking.cancelReason}` : ""}
              </p>
            )}
          </section>

          <section className={CARD} aria-labelledby="slots-heading">
            <h2 id="slots-heading" className="text-base font-semibold">
              Khung giờ
            </h2>
            <ul className="mt-3 flex flex-col divide-y">
              {slots.map((slot) => (
                <li key={slot.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium tabular-nums">
                      {formatRange(slot.startMinute, slot.endMinute)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDay(slot.date)} · {slot.unitName}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">{formatMoney(slot.price)}</span>
                </li>
              ))}
            </ul>
          </section>

          <CourtBookingExtras
            id={booking.id}
            extras={extras}
            services={extraServices}
            units={courtUnits}
            editable={open}
            today={today}
          />

          <section className={CARD} aria-labelledby="note-heading">
            <h2 id="note-heading" className="sr-only">
              Ghi chú nội bộ
            </h2>
            <CourtBookingNote id={booking.id} initial={booking.adminNote} />
          </section>
        </div>

        <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
          <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
            <p className="text-xs tracking-wide uppercase opacity-80">Tổng tiền</p>
            <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
              {formatMoney(booking.totalAmount)}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="opacity-80">Đã thu</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {formatMoney(booking.paidAmount)}
                </dd>
              </div>
              <div>
                <dt className="opacity-80">Còn lại</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{formatMoney(remaining)}</dd>
              </div>
              {refundDone > 0 && (
                <div>
                  <dt className="opacity-80">Đã hoàn</dt>
                  <dd className="mt-0.5 font-medium tabular-nums">{formatMoney(refundDone)}</dd>
                </div>
              )}
              {refundPending > 0 && (
                <div>
                  <dt className="opacity-80">Chờ hoàn</dt>
                  <dd className="mt-0.5 font-medium tabular-nums">{formatMoney(refundPending)}</dd>
                </div>
              )}
              {refundDone + refundPending > 0 && (
                <div className="col-span-2 border-t border-white/20 pt-3">
                  <dt className="opacity-80">Thực thu sau hoàn</dt>
                  <dd className="mt-0.5 font-medium tabular-nums">
                    {formatMoney(Math.max(0, booking.paidAmount - refundDone - refundPending))}
                  </dd>
                </div>
              )}
            </dl>
            {booking.status === "pending" && (
              <p className="mt-4 text-sm opacity-90">
                Cọc cần thu {formatMoney(booking.depositAmount)}
                {booking.expiresAt ? `, tự huỷ lúc ${formatDateTime(booking.expiresAt)}` : ""}.
              </p>
            )}
          </section>

          {booking.bankTransferStatus === "pending" && booking.paymentProof && (
            <section className={CARD} aria-labelledby="proof-heading">
              <h2 id="proof-heading" className="mb-4 text-base font-semibold">
                Biên lai chuyển khoản chờ duyệt
              </h2>
              <CourtBookingProof
                id={booking.id}
                path={booking.paymentProof}
                due={
                  booking.status === "pending" && booking.depositAmount > booking.paidAmount
                    ? booking.depositAmount - booking.paidAmount
                    : remaining
                }
              />
            </section>
          )}
          {booking.bankTransferStatus === "rejected" && (
            <p className="rounded-3xl bg-background p-5 text-sm">
              Biên lai gần nhất đã bị từ chối. Đang chờ khách tải lại ảnh khác.
            </p>
          )}

          {transfer && (
            <section className={CARD} aria-labelledby="qr-heading">
              <h2 id="qr-heading" className="mb-4 text-base font-semibold">
                Mã QR thanh toán
              </h2>
              <CourtBookingQr transfer={transfer} bookingId={booking.id} />
            </section>
          )}

          {canCollect && !transfer && (
            <section className={CARD} aria-labelledby="qr-heading">
              <h2 id="qr-heading" className="text-base font-semibold">
                Mã QR thanh toán
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Sân này chưa có tài khoản ngân hàng nhận tiền nên chưa tạo được mã QR. Nhập tài
                khoản ở trang Tài khoản ngân hàng của đối tác.
              </p>
            </section>
          )}

          {canCollect && (
            <section className={CARD} aria-labelledby="collect-heading">
              <h2 id="collect-heading" className="mb-4 text-base font-semibold">
                Thu tiền
              </h2>
              <CourtBookingCollect id={booking.id} remaining={remaining} />
            </section>
          )}

          <section className={CARD} aria-labelledby="payments-heading">
            <h2 id="payments-heading" className="text-base font-semibold">
              Giao dịch
            </h2>
            {booking.payments.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Chưa có giao dịch nào.</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y">
                {booking.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {payment.kind === "refund" ? "Hoàn tiền" : "Thu tiền"} ·{" "}
                        {payment.method
                          ? (PAYMENT_METHOD[payment.method] ?? payment.method)
                          : "chưa hoàn"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {payment.kind === "refund" && payment.status === "pending"
                          ? "Chờ hoàn tiền"
                          : (PAYMENT_STATE[payment.status] ?? payment.status)}
                        {payment.paidAt ? ` · ${formatDateTime(payment.paidAt)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {payment.kind === "refund" ? "-" : ""}
                      {formatMoney(payment.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
