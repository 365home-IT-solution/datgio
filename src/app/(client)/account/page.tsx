import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { COURT_BOOKING_STATUS, formatDay, slotSummary } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { GuestBookingLookup } from "@/features/court/components/guest-booking-lookup";
import { PageFrame } from "@/features/court/components/page-frame";
import { formatPhone } from "@/lib/phone";
import { accountApi, type MyCourtBookings } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

/** Trang cá nhân: không index (nội dung theo từng người). */
export const metadata: Metadata = {
  title: "Tài khoản",
  robots: { index: false, follow: false },
};

/** Tài khoản khách: thông tin và lịch sử đặt sân. Chưa đăng nhập thì hiện form tra cứu đơn bằng số điện thoại. */
export default function AccountPage() {
  return (
    <PageFrame
      trail={[{ name: "Tài khoản", path: routes.account }]}
      title="Tài khoản"
      description="Thông tin và lịch sử đặt sân. Chưa có tài khoản vẫn tra cứu được đơn bằng số điện thoại."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <AccountView />
      </Suspense>
    </PageFrame>
  );
}

async function AccountView() {
  const account = await getAccount();
  // Chưa đăng nhập (hoặc không phải khách): tra cứu đơn của khách vãng lai bằng số điện thoại
  if (account?.kind !== "customer") return <GuestBookingLookup />;

  let bookings: MyCourtBookings | null = null;
  try {
    const token = await getBackendAccessToken();
    if (!token) redirect(routes.login);
    bookings = await accountApi.courtBookings(token);
  } catch (error) {
    if (!(error instanceof BackendError)) throw error;
    if (error.status === 401) redirect(routes.login);
  }

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <section aria-labelledby="profile" className="h-fit rounded-2xl border p-5">
        <h2 id="profile" className="font-semibold">
          Thông tin
        </h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Họ tên</dt>
            <dd className="font-medium">{account.fullName ?? "Chưa cập nhật"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Số điện thoại</dt>
            <dd className="font-medium">{formatPhone(account.phone)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="history">
        <h2 id="history" className="text-xl font-semibold">
          Lịch sử đặt sân
        </h2>
        {bookings === null ? (
          <p className="mt-4 text-muted-foreground">
            Không tải được lịch sử đặt sân. Vui lòng thử lại sau.
          </p>
        ) : bookings.items.length === 0 ? (
          <div className="mt-4">
            <p className="text-muted-foreground">Bạn chưa có đơn đặt sân nào.</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl">
              <Link href={routes.sports}>Tìm sân</Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-4 divide-y rounded-2xl border">
            {bookings.items.map((booking) => {
              const days = booking.slots.map((slot) => slot.date).sort();
              return (
                <li key={booking.id} className="flex flex-wrap justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <Link
                      href={routes.court(booking.court.slug)}
                      className="font-medium hover:underline"
                    >
                      {booking.court.name}
                    </Link>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {days[0] ? `${formatDay(days[0])} · ` : ""}
                      {slotSummary(booking)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Mã đơn {booking.code}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-medium">{COURT_BOOKING_STATUS[booking.status].label}</p>
                    <p className="mt-1 text-muted-foreground">{formatMoney(booking.totalAmount)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
