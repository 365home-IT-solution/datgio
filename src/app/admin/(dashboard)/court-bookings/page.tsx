import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  BookingCheck,
  BookingSelectionProvider,
  DeleteSelectedBookings,
  ExportSelectedBookings,
  NotifySelectedBookings,
} from "@/features/admin/components/booking-selection";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  bookingDays,
  COURT_BOOKING_SOURCE,
  COURT_BOOKING_STATUS,
  COURT_BOOKING_STATUSES,
  formatDay,
  isDate,
  slotSummary,
  todayVietnam,
  addDays,
} from "@/features/admin/court-booking";
import { CourtCheckInScan } from "@/features/admin/components/court-booking-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { LiveRefresh } from "@/features/admin/components/live-refresh";
import {
  EmptyRows,
  Initial,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import type { CourtBooking, CourtBookingStatus } from "@/types/admin";

export const metadata: Metadata = { title: "Đặt sân" };

const PAGE_SIZE = 20;

const COLS =
  "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_8.5rem]";

const METHODS = [
  { value: "", label: "Tất cả" },
  { value: "cash", label: "Tiền mặt" },
  { value: "bank_transfer", label: "Chuyển khoản" },
  { value: "payos", label: "PayOS" },
] as const;
const METHOD_LABEL: Record<string, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
  payos: "PayOS",
};
const PAYMENTS = [
  { value: "", label: "Tất cả" },
  { value: "unpaid", label: "Chưa thu" },
  { value: "partial", label: "Thu một phần" },
  { value: "paid", label: "Đã thu đủ" },
  { value: "refund", label: "Có hoàn tiền" },
] as const;
const PAYMENT_STATUS: Record<string, { label: string; tone: "neutral" | "warn" | "good" | "bad" }> =
  {
    unpaid: { label: "Chưa thu", tone: "warn" },
    partial: { label: "Thu một phần", tone: "warn" },
    paid: { label: "Đã thu đủ", tone: "good" },
    refund_pending: { label: "Chờ hoàn tiền", tone: "bad" },
    refunded: { label: "Đã hoàn tiền", tone: "neutral" },
  };
const SLOT_COUNTS = [
  { value: "", label: "Tất cả" },
  { value: "1", label: "1 khung giờ" },
  { value: "2", label: "2 khung giờ" },
  { value: "3", label: "Từ 3 khung giờ" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Danh sách đơn đặt sân: hàng thẻ trạng thái, thanh lọc dạng viên thuốc, bảng các đơn */
export default async function CourtBookingsPage({
  searchParams,
}: PageProps<"/admin/court-bookings">) {
  const params = await searchParams;
  const rawStatus = one(params.status);
  const status = COURT_BOOKING_STATUSES.find((item) => item === rawStatus);
  const courtId = Number(one(params.court)) || undefined;
  const rawDate = one(params.date);
  const date = isDate(rawDate) ? rawDate : undefined;
  const rawFrom = one(params.from);
  const rawTo = one(params.to);
  const from = isDate(rawFrom) ? rawFrom : undefined;
  const to = isDate(rawTo) ? rawTo : undefined;
  const q = one(params.q)?.trim() || undefined;
  const cancelRequest = one(params.cancelRequest) === "pending";
  const method = METHODS.find((item) => item.value === one(params.method))?.value ?? "";
  const payment = PAYMENTS.find((item) => item.value === one(params.payment))?.value ?? "";
  const hasServices = one(params.hasServices) === "1";
  const slots = SLOT_COUNTS.find((item) => item.value === one(params.slots))?.value ?? "";
  const rawCreatedFrom = one(params.createdFrom);
  const rawCreatedTo = one(params.createdTo);
  const createdFrom = isDate(rawCreatedFrom) ? rawCreatedFrom : undefined;
  const createdTo = isDate(rawCreatedTo) ? rawCreatedTo : undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, courts] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtBookings(token, {
        status,
        courtId,
        date,
        from,
        to,
        q,
        cancelRequest: cancelRequest ? "pending" : undefined,
        method: method || undefined,
        payment: payment || undefined,
        hasServices: hasServices ? "1" : undefined,
        slots: slots || undefined,
        createdFrom,
        createdTo,
        page,
        limit: PAGE_SIZE,
      }),
      api.courts(token, { limit: 100 }),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const all = COURT_BOOKING_STATUSES.reduce((sum, item) => sum + (list.stats[item] ?? 0), 0);
  const today = todayVietnam();

  const href = (changes: {
    status?: CourtBookingStatus | "";
    court?: string;
    date?: string;
    from?: string;
    to?: string;
    method?: string;
    payment?: string;
    hasServices?: string;
    slots?: string;
    page?: number;
  }) => {
    const next = {
      status: status ?? "",
      court: courtId ? String(courtId) : "",
      date: date ?? "",
      from: from ?? "",
      to: to ?? "",
      method,
      payment,
      hasServices: hasServices ? "1" : "",
      slots,
      ...changes,
    };
    const search = new URLSearchParams();
    if (next.status) search.set("status", next.status);
    if (next.court) search.set("court", next.court);
    if (next.date) search.set("date", next.date);
    if (next.from) search.set("from", next.from);
    if (next.to) search.set("to", next.to);
    if (next.method) search.set("method", next.method);
    if (next.payment) search.set("payment", next.payment);
    if (next.hasServices) search.set("hasServices", next.hasServices);
    if (next.slots) search.set("slots", next.slots);
    if (createdFrom) search.set("createdFrom", createdFrom);
    if (createdTo) search.set("createdTo", createdTo);
    if (q) search.set("q", q);
    if (cancelRequest) search.set("cancelRequest", "pending");
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminCourtBookings}?${text}` : routes.adminCourtBookings;
  };

  const exportParams = new URLSearchParams();
  if (status) exportParams.set("status", status);
  if (courtId) exportParams.set("courtId", String(courtId));
  if (date) exportParams.set("date", date);
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);
  if (q) exportParams.set("q", q);
  if (cancelRequest) exportParams.set("cancelRequest", "pending");
  if (method) exportParams.set("method", method);
  if (payment) exportParams.set("payment", payment);
  if (hasServices) exportParams.set("hasServices", "1");
  if (slots) exportParams.set("slots", slots);
  if (createdFrom) exportParams.set("createdFrom", createdFrom);
  if (createdTo) exportParams.set("createdTo", createdTo);
  const exportHref = `/api/admin/court-bookings/export${exportParams.size > 0 ? `?${exportParams}` : ""}`;

  const dateOptions = [
    { label: "Tất cả ngày", value: "" },
    { label: "Hôm qua", value: addDays(today, -1) },
    { label: "Hôm nay", value: today },
    { label: "Ngày mai", value: addDays(today, 1) },
  ];
  const customDate = date && !dateOptions.some((option) => option.value === date) ? date : null;

  return (
    <>
      <LiveRefresh />
      <StageStrip
        arrows={false}
        tiles={[
          { label: "Tất cả", value: all, href: href({ status: "" }), active: !status },
          ...COURT_BOOKING_STATUSES.map((item) => ({
            label: COURT_BOOKING_STATUS[item].label,
            value: list.stats[item] ?? 0,
            href: href({ status: item }),
            active: item === status,
          })),
        ]}
      />

      <BookingSelectionProvider>
        <ListCard
          label="Danh sách đơn đặt sân"
          toolbar={
            <>
              <form
                action={routes.adminCourtBookings}
                role="search"
                className="relative w-full md:w-72"
              >
                {status && <input type="hidden" name="status" value={status} />}
                {courtId && <input type="hidden" name="court" value={courtId} />}
                {date && <input type="hidden" name="date" value={date} />}
                {from && <input type="hidden" name="from" value={from} />}
                {to && <input type="hidden" name="to" value={to} />}
                {cancelRequest && <input type="hidden" name="cancelRequest" value="pending" />}
                {method && <input type="hidden" name="method" value={method} />}
                {payment && <input type="hidden" name="payment" value={payment} />}
                {hasServices && <input type="hidden" name="hasServices" value="1" />}
                {slots && <input type="hidden" name="slots" value={slots} />}
                {createdFrom && <input type="hidden" name="createdFrom" value={createdFrom} />}
                {createdTo && <input type="hidden" name="createdTo" value={createdTo} />}
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  name="q"
                  defaultValue={q}
                  aria-label="Tìm đơn đặt sân"
                  placeholder="Tìm mã đơn, tên khách, SĐT"
                  className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                />
              </form>
              <FilterPill
                label="Sân"
                options={[
                  { label: "Tất cả", href: href({ court: "", page: 1 }), active: !courtId },
                  ...courts.items.map((court) => ({
                    label: court.name,
                    href: href({ court: String(court.id), page: 1 }),
                    active: court.id === courtId,
                  })),
                ]}
              />
              <FilterPill
                label="Ngày chơi"
                options={[
                  ...dateOptions.map((option) => ({
                    label: option.label,
                    href: href({ date: option.value, from: "", to: "", page: 1 }),
                    active: option.value === (date ?? ""),
                  })),
                  ...(customDate
                    ? [
                        {
                          label: formatDay(customDate),
                          href: href({ date: customDate }),
                          active: true,
                        },
                      ]
                    : []),
                ]}
              />
              <form
                action={routes.adminCourtBookings}
                aria-label="Lọc theo khoảng ngày chơi"
                className="flex flex-wrap items-center gap-2"
              >
                {status && <input type="hidden" name="status" value={status} />}
                {courtId && <input type="hidden" name="court" value={courtId} />}
                {q && <input type="hidden" name="q" value={q} />}
                {cancelRequest && <input type="hidden" name="cancelRequest" value="pending" />}
                {method && <input type="hidden" name="method" value={method} />}
                {payment && <input type="hidden" name="payment" value={payment} />}
                {hasServices && <input type="hidden" name="hasServices" value="1" />}
                {slots && <input type="hidden" name="slots" value={slots} />}
                {createdFrom && <input type="hidden" name="createdFrom" value={createdFrom} />}
                {createdTo && <input type="hidden" name="createdTo" value={createdTo} />}
                <input
                  type="date"
                  name="from"
                  defaultValue={from}
                  aria-label="Từ ngày"
                  className="h-10 rounded-full border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span aria-hidden className="text-muted-foreground">
                  đến
                </span>
                <input
                  type="date"
                  name="to"
                  defaultValue={to}
                  aria-label="Đến ngày"
                  className="h-10 rounded-full border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button type="submit" variant="outline" className="h-10 rounded-full px-4 text-sm">
                  Lọc
                </Button>
              </form>
              <FilterPill
                label="Thanh toán"
                options={PAYMENTS.map((item) => ({
                  label: item.label,
                  href: href({ payment: item.value, page: 1 }),
                  active: item.value === payment,
                }))}
              />
              <FilterPill
                label="Phương thức"
                options={METHODS.map((item) => ({
                  label: item.label,
                  href: href({ method: item.value, page: 1 }),
                  active: item.value === method,
                }))}
              />
              <FilterPill
                label="Dịch vụ"
                options={[
                  {
                    label: "Tất cả",
                    href: href({ hasServices: "", page: 1 }),
                    active: !hasServices,
                  },
                  {
                    label: "Có dịch vụ kèm",
                    href: href({ hasServices: "1", page: 1 }),
                    active: hasServices,
                  },
                ]}
              />
              <FilterPill
                label="Số khung giờ"
                options={SLOT_COUNTS.map((item) => ({
                  label: item.label,
                  href: href({ slots: item.value, page: 1 }),
                  active: item.value === slots,
                }))}
              />
              <form
                action={routes.adminCourtBookings}
                aria-label="Lọc theo ngày tạo đơn"
                className="flex flex-wrap items-center gap-2"
              >
                {status && <input type="hidden" name="status" value={status} />}
                {courtId && <input type="hidden" name="court" value={courtId} />}
                {q && <input type="hidden" name="q" value={q} />}
                {date && <input type="hidden" name="date" value={date} />}
                {from && <input type="hidden" name="from" value={from} />}
                {to && <input type="hidden" name="to" value={to} />}
                {cancelRequest && <input type="hidden" name="cancelRequest" value="pending" />}
                {method && <input type="hidden" name="method" value={method} />}
                {payment && <input type="hidden" name="payment" value={payment} />}
                {hasServices && <input type="hidden" name="hasServices" value="1" />}
                {slots && <input type="hidden" name="slots" value={slots} />}
                <span className="text-sm whitespace-nowrap text-muted-foreground">Tạo từ</span>
                <input
                  type="date"
                  name="createdFrom"
                  defaultValue={createdFrom}
                  aria-label="Ngày tạo từ"
                  className="h-10 rounded-full border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <input
                  type="date"
                  name="createdTo"
                  defaultValue={createdTo}
                  aria-label="Ngày tạo đến"
                  className="h-10 rounded-full border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button type="submit" variant="outline" className="h-10 rounded-full px-4 text-sm">
                  Lọc
                </Button>
              </form>
              <Button
                asChild
                variant={cancelRequest ? "default" : "outline"}
                className="ml-auto h-10 rounded-full px-5 text-sm"
              >
                <Link
                  prefetch={false}
                  href={
                    cancelRequest
                      ? routes.adminCourtBookings
                      : `${routes.adminCourtBookings}?cancelRequest=pending`
                  }
                >
                  Yêu cầu huỷ ({list.cancelRequestsPending})
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-10 rounded-full px-5 text-sm">
                <a href={exportHref} download>
                  <Download aria-hidden />
                  Xuất Excel
                </a>
              </Button>
              <Button asChild variant="outline" className="h-10 rounded-full px-5 text-sm">
                <a
                  href={`${exportHref}${exportParams.size > 0 ? "&" : "?"}format=accounting`}
                  download
                >
                  <Download aria-hidden />
                  Xuất kế toán
                </a>
              </Button>
              <CourtCheckInScan />
              <Button asChild variant="outline" className="h-10 rounded-full px-5 text-sm">
                <Link prefetch={false} href={routes.adminCourtBookingCalendar}>
                  <CalendarDays aria-hidden />
                  Lịch sân
                </Link>
              </Button>
              <Button
                asChild
                className="h-10 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
              >
                <Link prefetch={false} href={routes.adminCourtBookingNew}>
                  <Plus aria-hidden />
                  Tạo đơn
                </Link>
              </Button>
              <ExportSelectedBookings />
              <NotifySelectedBookings />
              <DeleteSelectedBookings />
            </>
          }
        >
          <div className="md:pl-7">
            <TableHead
              cols={COLS}
              labels={[
                "Khách",
                "Sân · khung giờ",
                "Ngày chơi",
                "Giá trị",
                "Phát sinh",
                "Đã thu",
                "Phương thức",
                "Trạng thái",
              ]}
            />
          </div>
          {list.items.length === 0 ? (
            <EmptyRows>
              {status || courtId || date || from || to || q || cancelRequest
                ? "Không có đơn nào khớp bộ lọc."
                : "Chưa có đơn đặt sân nào."}
            </EmptyRows>
          ) : (
            list.items.map((booking) => (
              <div key={booking.id} className="flex items-center gap-2 md:gap-3">
                <BookingCheck id={booking.id} code={booking.code} />
                <div className="min-w-0 flex-1">
                  <BookingRow booking={booking} />
                </div>
              </div>
            ))
          )}
        </ListCard>
      </BookingSelectionProvider>

      {pages > 1 && (
        <nav aria-label="Trang" className="flex items-center justify-center gap-3">
          <PageLink href={href({ page: page - 1 })} disabled={page <= 1} label="Trang trước">
            <ChevronLeft aria-hidden />
          </PageLink>
          <span className="text-sm text-muted-foreground tabular-nums">
            Trang {page} / {pages}
          </span>
          <PageLink href={href({ page: page + 1 })} disabled={page >= pages} label="Trang sau">
            <ChevronRight aria-hidden />
          </PageLink>
        </nav>
      )}
    </>
  );
}

function BookingRow({ booking }: { booking: CourtBooking }) {
  const stage = COURT_BOOKING_STATUS[booking.status];
  const days = bookingDays(booking);
  const unpaid = booking.paidAmount < booking.totalAmount;
  return (
    <TableRow cols={COLS} href={routes.adminCourtBooking(booking.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <Initial name={booking.buyer.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{booking.buyer.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {booking.code} · {booking.buyer.phone}
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate text-sm">{booking.court.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{slotSummary(booking)}</span>
      </span>
      <span className="hidden min-w-0 text-sm tabular-nums md:block">
        {days ? (
          <>
            <span className="block truncate">{formatDay(days.first)}</span>
            {days.last !== days.first && (
              <span className="block truncate text-xs text-muted-foreground">
                đến {formatDay(days.last)}
              </span>
            )}
          </>
        ) : (
          "—"
        )}
      </span>
      <span className="hidden text-sm tabular-nums md:block">
        {formatMoney(booking.totalAmount)}
        <span className="block text-xs text-muted-foreground">
          {COURT_BOOKING_SOURCE[booking.source]}
        </span>
      </span>
      <span className="hidden truncate text-sm tabular-nums md:block">
        {booking.extraAmount > 0 ? formatMoney(booking.extraAmount) : "—"}
      </span>
      <span className="hidden truncate text-sm tabular-nums md:block">
        {formatMoney(booking.paidAmount)}
        {booking.paymentStatus && PAYMENT_STATUS[booking.paymentStatus] && (
          <span className="mt-1 block">
            <StatusPill tone={PAYMENT_STATUS[booking.paymentStatus].tone}>
              {PAYMENT_STATUS[booking.paymentStatus].label}
            </StatusPill>
          </span>
        )}
        {unpaid && booking.status !== "cancelled" && (
          <span className="block text-xs text-muted-foreground">
            còn {formatMoney(booking.totalAmount - booking.paidAmount)}
          </span>
        )}
      </span>
      <span className="hidden truncate text-sm md:block">
        {METHOD_LABEL[
          booking.payments.filter((p) => p.kind === "payment" && p.status === "paid").at(-1)
            ?.method ?? ""
        ] ?? "—"}
      </span>
      <StatusPill tone={stage.tone}>{stage.label}</StatusPill>
    </TableRow>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <Button
        variant="outline"
        size="icon"
        disabled
        aria-label={label}
        className="size-10 rounded-full"
      >
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
      <Link prefetch={false} href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
