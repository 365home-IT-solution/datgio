import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { BookingCancel } from "@/features/account/components/booking-cancel";
import { BookingReschedule } from "@/features/account/components/booking-reschedule";
import { InvoiceRequestButton } from "@/features/account/components/account-court-actions";
import {
  COURT_BOOKING_STATUS,
  formatDay,
  formatMinute,
  todayVietnam,
} from "@/features/admin/court-booking";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { PageFrame } from "@/features/court/components/page-frame";
import { TransferPanel } from "@/features/court/components/transfer-panel";
import { accountApi } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export const metadata: Metadata = {
  title: "Chi tiết đơn đặt sân",
  robots: { index: false, follow: false },
};

type Props = PageProps<"/account/bookings/[code]">;

/** Chi tiết đơn của khách đăng nhập (như trang thông tin đặt sân của 365sport). */
export default function AccountBookingPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function load(code: string) {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) redirect(routes.login);
  try {
    const booking = await accountApi.booking(token, code);
    // Phần phụ: lỗi một phần không làm mất thông tin đơn
    const [preview, checkIn, invoices] = await Promise.all([
      accountApi.cancelPreview(token, code).catch(() => null),
      booking.status === "confirmed" ? accountApi.checkInCode(token, code).catch(() => null) : null,
      accountApi.invoices(token).catch(() => null),
    ]);
    return {
      booking,
      preview,
      checkIn,
      invoice: invoices?.items.find((item) => item.bookingCode === booking.code) ?? null,
    };
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) notFound();
    if (error instanceof BackendError && error.status === 401) redirect(routes.login);
    throw error;
  }
}

async function Detail({ params }: Pick<Props, "params">) {
  const { code } = await params;
  const { booking, preview, checkIn, invoice } = await load(code);
  const slots = booking.slots.filter((slot) => slot.status === "active");
  const remaining = Math.max(0, booking.totalAmount - booking.paidAmount);
  const refunds = booking.payments.filter((payment) => payment.kind === "refund");
  const canReschedule =
    booking.status === "confirmed" && booking.rescheduleCount === 0 && !booking.checkedInAt;

  return (
    <PageFrame
      trail={[
        { name: "Tài khoản", path: routes.account },
        { name: booking.code, path: routes.accountBooking(booking.code) },
      ]}
      title={booking.court.name}
      description={`Đơn ${booking.code} · ${COURT_BOOKING_STATUS[booking.status].label}`}
    >
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <section aria-labelledby="slots" className="rounded-2xl border p-5">
            <h2 id="slots" className="font-semibold">
              Khung giờ
            </h2>
            <ul className="mt-3 divide-y">
              {slots.map((slot) => (
                <li key={slot.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span>
                    <strong>{slot.unitName}</strong> · {formatDay(slot.date)},{" "}
                    {formatMinute(slot.startMinute)} - {formatMinute(slot.endMinute)}
                  </span>
                  <span>{formatMoney(slot.price)}</span>
                </li>
              ))}
              {slots.length === 0 && (
                <li className="py-2 text-sm text-muted-foreground">Không còn khung giờ nào.</li>
              )}
            </ul>
            <p className="mt-3 text-sm">
              <Link href={routes.court(booking.court.slug)} className="underline">
                Xem sân
              </Link>
            </p>
          </section>

          {booking.status === "pending" && (
            <section aria-labelledby="pay" className="rounded-2xl border p-5">
              <h2 id="pay" className="font-semibold">
                Thanh toán
              </h2>
              {booking.expiresAt && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Thanh toán trước {formatDateTime(booking.expiresAt)}, quá hạn đơn tự huỷ.
                </p>
              )}
              <TransferPanel code={booking.code} phone={booking.buyer.phone} />
            </section>
          )}

          {checkIn && (
            <section aria-labelledby="checkin" className="rounded-2xl border p-5">
              <h2 id="checkin" className="font-semibold">
                Mã nhận sân
              </h2>
              <p className="mt-3 flex items-center gap-3">
                <span className="font-mono text-3xl font-bold tracking-widest">
                  {checkIn.checkInCode}
                </span>
                <CopyButton value={checkIn.checkInCode} label="mã nhận sân" />
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {checkIn.checkedInAt
                  ? `Đã nhận sân lúc ${formatDateTime(checkIn.checkedInAt)}.`
                  : "Đọc mã này cho nhân viên khi tới sân (dùng được từ 30 phút trước giờ chơi)."}
              </p>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="money" className="rounded-2xl border p-5 text-sm">
            <h2 id="money" className="text-base font-semibold">
              Thanh toán
            </h2>
            <dl className="mt-3 space-y-2">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Tổng tiền</dt>
                <dd className="font-semibold">{formatMoney(booking.totalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Đã thanh toán</dt>
                <dd>{formatMoney(booking.paidAmount)}</dd>
              </div>
              {refunds.map((refund) => (
                <div key={refund.id} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Hoàn tiền</dt>
                  <dd className="text-right">
                    {formatMoney(refund.amount)}
                    <span className="block text-xs text-muted-foreground">
                      {refund.status === "paid"
                        ? `Đã hoàn${refund.paidAt ? ` lúc ${formatDateTime(refund.paidAt)}` : ""}`
                        : refund.status === "pending"
                          ? "Chi nhánh đang xử lý, bạn sẽ nhận lại tiền sớm"
                          : "Khoản hoàn không thành công, hãy liên hệ chi nhánh"}
                    </span>
                  </dd>
                </div>
              ))}
              {remaining > 0 && booking.status !== "cancelled" && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Còn lại</dt>
                  <dd>{formatMoney(remaining)}</dd>
                </div>
              )}
            </dl>
            {(booking.status === "confirmed" || booking.status === "completed") &&
              booking.totalAmount > 0 && (
                <div className="mt-4 border-t pt-4">
                  {!invoice || invoice.status === "rejected" ? (
                    <InvoiceRequestButton code={booking.code} resend={Boolean(invoice)} />
                  ) : (
                    <p className="text-muted-foreground">
                      {invoice.status === "issued"
                        ? `Hoá đơn số ${invoice.invoiceNumber ?? ""} đã xuất`
                        : "Đang chờ xuất hoá đơn"}
                      {invoice.status === "issued" && invoice.hasInvoiceFile && (
                        <>
                          {" · "}
                          <a
                            href={`/api/account/court-invoices/${invoice.id}/file`}
                            download
                            className="font-medium text-foreground underline"
                          >
                            Tải hoá đơn
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}
          </section>

          {(canReschedule || preview) && booking.status !== "cancelled" && (
            <section aria-labelledby="manage" className="space-y-3 rounded-2xl border p-5">
              <h2 id="manage" className="font-semibold">
                Thay đổi đơn
              </h2>
              {canReschedule && <BookingReschedule code={booking.code} today={todayVietnam()} />}
              {preview && <BookingCancel code={booking.code} preview={preview} />}
            </section>
          )}
          {booking.status === "cancelled" && booking.cancelReason && (
            <p className="text-sm text-muted-foreground">Lý do huỷ: {booking.cancelReason}</p>
          )}
        </aside>
      </div>
    </PageFrame>
  );
}
