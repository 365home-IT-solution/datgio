import { ratingApi, type WishlistItem } from "@/services/backend/court-rating";
import { PointsCard } from "@/features/account/components/points-card";
import { AccountSettings } from "@/features/account/components/account-settings";
import { ReferralCard } from "@/features/account/components/referral-card";
import { SkillCard } from "@/features/account/components/skill-card";
import { PackagePurchase } from "@/features/account/components/package-purchase";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  addDays,
  COURT_BOOKING_STATUS,
  formatDay,
  formatMinute,
  slotSummary,
  todayVietnam,
} from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { openMatchEnabled } from "@/features/open-match/load";
import { MarkNoticesRead } from "@/features/account/components/mark-notices-read";
import { GuestBookingLookup } from "@/features/court/components/guest-booking-lookup";
import { PageFrame } from "@/features/court/components/page-frame";
import { formatPhone } from "@/lib/phone";
import {
  InvoiceRequestButton,
  WaitlistRemoveButton,
} from "@/features/account/components/account-court-actions";
import {
  accountApi,
  type MyCourtBookings,
  type MyInvoice,
  type MyNotification,
  type MyPackage,
  type MyPoints,
  type MyProfile,
  type MyReferral,
  type MyWaitlist,
  type PlanOnSale,
} from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";
import { playerSkillApi } from "@/services/backend/player-skill";
import type { MySkills } from "@/types/player-skill";

/** Trang cá nhân: không index (nội dung theo từng người). */
export const metadata: Metadata = {
  title: "Tài khoản",
  robots: { index: false, follow: false },
};

/** Tài khoản khách: thông tin và lịch sử đặt sân. Chưa đăng nhập thì hiện form tra cứu đơn bằng số điện thoại. */
/** Ngày cùng thứ trong tuần với `first` nhưng không sớm hơn ngày mai: dùng cho nút "Đặt lại" */
function sameWeekdayFrom(first: string, today: string): string {
  let date = first;
  while (date <= today) date = addDays(date, 7);
  return date;
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <PageFrame
      trail={[{ name: "Tài khoản", path: routes.account }]}
      title="Tài khoản"
      description="Thông tin và lịch sử đặt sân. Chưa có tài khoản vẫn tra cứu được đơn bằng số điện thoại."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <AccountView searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

const PAGE_SIZE = 20;
const positiveInt = (value: string | string[] | undefined) => {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Đường dẫn trang tài khoản kèm trang và sân đang lọc (`?trang=`, `?san=`) */
const historyHref = (page: number, courtId?: number) => {
  const query = new URLSearchParams();
  if (page > 1) query.set("trang", String(page));
  if (courtId) query.set("san", String(courtId));
  const text = query.toString();
  return text ? `${routes.account}?${text}` : routes.account;
};

async function AccountView({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const account = await getAccount();
  const query = await searchParams;
  const pageNo = positiveInt(query.trang) ?? 1;
  const courtFilter = positiveInt(query.san);
  // Chưa đăng nhập (hoặc không phải khách): tra cứu đơn của khách vãng lai bằng số điện thoại
  if (account?.kind !== "customer") return <GuestBookingLookup />;

  let bookings: MyCourtBookings | null = null;
  let packages: MyPackage[] = [];
  let plans: PlanOnSale[] = [];
  let invoices: MyInvoice[] = [];
  let waitlist: MyWaitlist[] = [];
  let points: MyPoints | null = null;
  let referral: MyReferral | null = null;
  let profile: MyProfile | null = null;
  let canOpenMatch = false;
  let skills: MySkills | null = null;
  let wishlist: WishlistItem[] = [];
  let notices: { items: MyNotification[]; unread: number } = { items: [], unread: 0 };
  try {
    const token = await getBackendAccessToken();
    if (!token) redirect(routes.login);
    bookings = await accountApi.courtBookings(token, pageNo, PAGE_SIZE, courtFilter);
    canOpenMatch = await openMatchEnabled(token);
    // Phần phụ: lỗi một phần không làm mất lịch sử đặt sân
    const extra = await Promise.allSettled([
      accountApi.packages(token),
      accountApi.plansOnSale(),
      accountApi.invoices(token),
      accountApi.waitlist(token),
      accountApi.notifications(token),
      accountApi.points(token),
      ratingApi.wishlist(token),
      accountApi.referral(token),
      accountApi.profile(token),
      playerSkillApi.mine(token),
    ]);
    if (extra[0].status === "fulfilled") packages = extra[0].value.items;
    if (extra[1].status === "fulfilled") plans = extra[1].value.items;
    if (extra[2].status === "fulfilled") invoices = extra[2].value.items;
    if (extra[3].status === "fulfilled") waitlist = extra[3].value.items;
    if (extra[4].status === "fulfilled") notices = extra[4].value;
    if (extra[5].status === "fulfilled") points = extra[5].value;
    if (extra[6].status === "fulfilled") wishlist = extra[6].value.items;
    if (extra[7].status === "fulfilled") referral = extra[7].value;
    if (extra[8].status === "fulfilled") profile = extra[8].value;
    if (extra[9].status === "fulfilled") skills = extra[9].value;
  } catch (error) {
    if (!(error instanceof BackendError)) throw error;
    if (error.status === 401) redirect(routes.login);
  }

  const invoiceOf = new Map(invoices.map((item) => [item.bookingCode, item]));
  const today = todayVietnam();

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <section aria-labelledby="profile" className="h-fit rounded-2xl border p-5 max-lg:order-2">
        <h2 id="profile" className="font-semibold">
          Thông tin
        </h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Họ tên</dt>
            <dd className="font-medium">
              {profile?.fullName ?? account.fullName ?? "Chưa cập nhật"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Số điện thoại</dt>
            <dd className="font-medium">{formatPhone(account.phone)}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link href={routes.accountCoupons}>Mã giảm giá</Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link href={routes.accountChat}>Chat hỗ trợ</Link>
          </Button>
        </div>
        {points && <PointsCard points={points} />}
        {referral && <ReferralCard referral={referral} />}
        {skills && <SkillCard data={skills} />}
        {profile && <AccountSettings profile={profile} />}
      </section>

      <div className="min-w-0 space-y-10">
        <section aria-labelledby="history">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="history" className="text-xl font-semibold">
              Lịch sử đặt sân
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="rounded-xl">
                <Link prefetch={false} href={routes.teams}>
                  Đội nhóm
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link prefetch={false} href={routes.funds}>
                  Quỹ nhóm
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link prefetch={false} href={routes.tournaments}>
                  Giải đấu
                </Link>
              </Button>
              {canOpenMatch && (
                <Button asChild variant="outline" className="rounded-xl">
                  <Link prefetch={false} href={routes.openMatches}>
                    Tìm bạn chơi
                  </Link>
                </Button>
              )}
            </div>
          </div>
          {bookings && bookings.courts.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Lọc theo sân">
              <Button
                asChild
                size="sm"
                variant={courtFilter ? "outline" : "default"}
                className="rounded-full"
              >
                <Link
                  prefetch={false}
                  href={historyHref(1)}
                  aria-current={courtFilter ? undefined : "true"}
                >
                  Tất cả sân
                </Link>
              </Button>
              {bookings.courts.map((court) => (
                <Button
                  key={court.id}
                  asChild
                  size="sm"
                  variant={courtFilter === court.id ? "default" : "outline"}
                  className="rounded-full"
                >
                  <Link
                    prefetch={false}
                    href={historyHref(1, court.id)}
                    aria-current={courtFilter === court.id ? "true" : undefined}
                  >
                    {court.name}
                  </Link>
                </Button>
              ))}
            </div>
          )}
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
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button asChild size="sm" className="rounded-xl">
                          <Link prefetch={false} href={routes.accountBooking(booking.code)}>
                            {booking.status === "pending" ? "Thanh toán" : "Xem chi tiết"}
                          </Link>
                        </Button>
                        {(booking.status === "confirmed" || booking.status === "completed") &&
                          days[0] && (
                            <Button asChild variant="outline" size="sm" className="rounded-xl">
                              <Link
                                prefetch={false}
                                href={`${routes.court(booking.court.slug)}?date=${sameWeekdayFrom(days[0], today)}#court-booking`}
                              >
                                Đặt lại
                              </Link>
                            </Button>
                          )}
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="font-medium">{COURT_BOOKING_STATUS[booking.status].label}</p>
                      <p className="mt-1 text-muted-foreground">
                        {formatMoney(booking.totalAmount)}
                      </p>
                      {canOpenMatch &&
                        booking.status === "confirmed" &&
                        (days[0] ?? "") >= today && (
                          <Button asChild variant="outline" size="sm" className="mt-2 rounded-xl">
                            <Link prefetch={false} href={routes.openMatchNew(booking.id)}>
                              Mở kèo tìm bạn chơi
                            </Link>
                          </Button>
                        )}
                      {(booking.status === "confirmed" || booking.status === "completed") &&
                        booking.totalAmount > 0 &&
                        (() => {
                          const invoice = invoiceOf.get(booking.code);
                          if (!invoice || invoice.status === "rejected") {
                            return (
                              <div className="mt-2 space-y-1">
                                {invoice?.rejectReason && (
                                  <p className="text-xs text-destructive">
                                    Hoá đơn bị từ chối: {invoice.rejectReason}
                                  </p>
                                )}
                                <InvoiceRequestButton
                                  code={booking.code}
                                  resend={Boolean(invoice)}
                                />
                              </div>
                            );
                          }
                          return (
                            <p className="mt-2 text-xs text-muted-foreground">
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
                          );
                        })()}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {bookings && bookings.total > PAGE_SIZE && (
            <nav
              aria-label="Phân trang lịch sử đặt sân"
              className="mt-4 flex items-center justify-between gap-3"
            >
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50"
                aria-disabled={pageNo <= 1}
              >
                <Link
                  prefetch={false}
                  href={historyHref(pageNo - 1, courtFilter)}
                  aria-label="Trang trước"
                >
                  Trang trước
                </Link>
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums">
                Trang {pageNo} / {Math.ceil(bookings.total / PAGE_SIZE)}
              </span>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50"
                aria-disabled={pageNo >= Math.ceil(bookings.total / PAGE_SIZE)}
              >
                <Link
                  prefetch={false}
                  href={historyHref(pageNo + 1, courtFilter)}
                  aria-label="Trang sau"
                >
                  Trang sau
                </Link>
              </Button>
            </nav>
          )}
        </section>

        {notices.items.length > 0 && (
          <section aria-labelledby="notices">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="notices" className="text-xl font-semibold">
                Thông báo{notices.unread > 0 ? ` (${notices.unread} chưa đọc)` : ""}
              </h2>
              {notices.unread > 0 && <MarkNoticesRead />}
            </div>
            <ul className="mt-4 divide-y rounded-2xl border">
              {notices.items.slice(0, 8).map((item) => (
                <li key={item.id} className="px-5 py-3 text-sm">
                  <p className={item.read ? "font-medium" : "font-semibold"}>{item.title}</p>
                  <p className="mt-0.5 text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="packages">
          <h2 id="packages" className="text-xl font-semibold">
            Gói nhiều buổi của tôi
          </h2>
          {packages.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Bạn chưa có gói nào.{" "}
              {plans.length > 0
                ? "Mua một trong các gói đang bán bên dưới."
                : "Liên hệ sân để mua gói nhiều buổi."}
            </p>
          ) : (
            <ul className="mt-4 divide-y rounded-2xl border">
              {packages.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{item.name}</p>
                    <p className="text-muted-foreground">{item.courtName}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums">
                      Còn {item.sessionsRemaining}/{item.sessionsTotal} buổi
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.valid
                        ? item.expiresAt
                          ? `Hạn ${new Date(item.expiresAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`
                          : "Không hết hạn"
                        : "Hết buổi hoặc hết hạn"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {plans.length > 0 && (
            <>
              <h3 className="mt-6 font-medium">Gói đang bán</h3>
              <ul className="mt-3 divide-y rounded-2xl border">
                {plans.map((plan) => (
                  <li
                    key={plan.id}
                    className="flex flex-wrap justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{plan.name}</p>
                      <p className="text-muted-foreground">
                        {plan.courtName} · {plan.sessionsCount} buổi
                        {plan.validityDays ? ` · dùng trong ${plan.validityDays} ngày` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className="font-medium tabular-nums">{formatMoney(plan.price)}</p>
                      <PackagePurchase planId={plan.id} name={plan.name} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {wishlist.length > 0 && (
          <section aria-labelledby="wishlist">
            <h2 id="wishlist" className="text-xl font-semibold">
              Sân yêu thích
            </h2>
            <ul className="mt-4 divide-y rounded-2xl border">
              {wishlist.map((item) => (
                <li
                  key={item.courtId}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{item.name}</p>
                    {item.address && <p className="text-muted-foreground">{item.address}</p>}
                  </div>
                  <span className="flex items-center gap-3">
                    {item.ratingScore !== null && (
                      <span className="text-muted-foreground tabular-nums">
                        {item.ratingScore.toFixed(1)} sao
                      </span>
                    )}
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <Link href={routes.court(item.slug)}>Xem sân</Link>
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {waitlist.length > 0 && (
          <section aria-labelledby="waitlist">
            <h2 id="waitlist" className="text-xl font-semibold">
              Đang chờ chỗ trống
            </h2>
            <ul className="mt-4 divide-y rounded-2xl border">
              {waitlist.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {item.court} · {item.unit}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDay(item.date)} · {formatMinute(item.startMinute)} -{" "}
                      {formatMinute(item.endMinute)}
                    </p>
                  </div>
                  <WaitlistRemoveButton id={item.id} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
