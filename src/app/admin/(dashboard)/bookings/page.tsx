import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { bookingStage } from "@/features/admin/booking-stage";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  ProgressBar,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { OrderSummary } from "@/types/admin";

export const metadata: Metadata = { title: "Đặt phòng" };

const PAGE_SIZE = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Giờ hiện tại của máy chủ (tách khỏi component để render giữ đúng quy tắc thuần của React) */
const currentTime = () => Date.now();

const STAGES = [
  { value: "", label: "Tất cả", key: "all" },
  { value: "pending", label: "Chờ nhận phòng", key: "pending" },
  { value: "checked_in", label: "Đã nhận phòng", key: "checked_in" },
  { value: "staying", label: "Đang ở", key: "staying" },
  { value: "checked_out", label: "Đã trả phòng", key: "checked_out" },
  { value: "cancelled", label: "Đã huỷ", key: "cancelled" },
] as const;

const PAYMENTS = [
  { value: "", label: "Tất cả" },
  { value: "pending", label: "Chưa thanh toán" },
  { value: "deposit", label: "Đã cọc" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "failed", label: "Thanh toán lỗi" },
  { value: "cancelled_payment", label: "Đã huỷ thanh toán" },
  { value: "refunded", label: "Đã hoàn tiền" },
] as const;

const COLS =
  "md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.9fr)_minmax(0,1.1fr)_8.5rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const dateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso))
    : "—";

/** Thời điểm nhận phòng so với bây giờ và tiến độ lưu trú (0–1) cho cột "Nhận / trả phòng" */
function stayTiming(order: OrderSummary, now: number) {
  const start = order.checkinAt ? new Date(order.checkinAt).getTime() : null;
  const end = order.checkoutAt ? new Date(order.checkoutAt).getTime() : null;
  if (order.cancelled || start === null) return { text: "", urgent: false, progress: 0 };
  if (now < start) {
    const hours = Math.ceil((start - now) / HOUR);
    const text = hours < 24 ? `còn ${hours} giờ` : `còn ${Math.ceil((start - now) / DAY)} ngày`;
    return { text, urgent: hours < 24, progress: 0 };
  }
  const progress = end && end > start ? (now - start) / (end - start) : 1;
  return { text: progress >= 1 ? "đã kết thúc" : "đang lưu trú", urgent: false, progress };
}

/** Danh sách đặt phòng theo giao diện mẫu: hàng thẻ trạng thái, thanh lọc dạng viên thuốc, bảng các đơn */
export default async function BookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const params = await searchParams;
  const stage = STAGES.find((item) => item.value === one(params.stage))?.value ?? "";
  const payment = PAYMENTS.find((item) => item.value === one(params.payment))?.value ?? "";
  const branchId = Number(one(params.branch)) || undefined;
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, branches] = await loadAdmin((api, token) =>
    Promise.all([
      api.orders(token, {
        stage: stage || undefined,
        payment: payment || undefined,
        branchId,
        q,
        page,
        limit: PAGE_SIZE,
      }),
      api.branches(token),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const now = currentTime();

  const href = (changes: { stage?: string; payment?: string; branch?: string; page?: number }) => {
    const next = {
      stage,
      payment,
      branch: branchId ? String(branchId) : "",
      ...changes,
    };
    const search = new URLSearchParams();
    if (next.stage) search.set("stage", next.stage);
    if (next.payment) search.set("payment", next.payment);
    if (next.branch) search.set("branch", next.branch);
    if (q) search.set("q", q);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminBookings}?${text}` : routes.adminBookings;
  };

  return (
    <>
      <StageStrip
        arrows
        tiles={STAGES.map((item) => ({
          label: item.label,
          value: list.counts[item.key],
          href: href({ stage: item.value }),
          active: item.value === stage,
        }))}
      />

      <ListCard
        label="Danh sách đặt phòng"
        toolbar={
          <>
            <form action={routes.adminBookings} role="search" className="relative w-full md:w-72">
              {stage && <input type="hidden" name="stage" value={stage} />}
              {payment && <input type="hidden" name="payment" value={payment} />}
              {branchId && <input type="hidden" name="branch" value={branchId} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm đặt phòng"
                placeholder="Tìm mã đơn, tên khách, SĐT"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            <FilterPill
              label="Chi nhánh"
              options={[
                { label: "Tất cả", href: href({ branch: "", page: 1 }), active: !branchId },
                ...branches.map((branch) => ({
                  label: branch.name,
                  href: href({ branch: String(branch.id), page: 1 }),
                  active: branch.id === branchId,
                })),
              ]}
            />
            <FilterPill
              label="Thanh toán"
              options={PAYMENTS.map((item) => ({
                label: item.label,
                href: href({ payment: item.value, page: 1 }),
                active: item.value === payment,
              }))}
            />
            <Button
              asChild
              className="ml-auto h-10 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
            >
              <Link prefetch={false} href={routes.adminBookingNew}>
                <Plus aria-hidden />
                Tạo booking
              </Link>
            </Button>
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={[
            "Khách",
            "Phòng · Chi nhánh",
            "Giá trị",
            "Nhận / trả phòng",
            "Thanh toán",
            "Trạng thái",
          ]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {stage || payment || branchId || q
              ? "Không có đơn nào khớp bộ lọc."
              : "Chưa có đơn đặt phòng nào."}
          </EmptyRows>
        ) : (
          list.items.map((order) => <BookingRow key={order.id} order={order} now={now} />)
        )}
      </ListCard>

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

const PAYMENT_LABEL = Object.fromEntries(PAYMENTS.map((item) => [item.value, item.label]));

function BookingRow({ order, now }: { order: OrderSummary; now: number }) {
  const status = bookingStage(order);
  const timing = stayTiming(order, now);
  return (
    <TableRow cols={COLS} href={routes.adminBooking(order.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <Initial name={order.guest} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{order.guest}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {order.orderCode ?? `#${order.id}`}
            {order.phone ? ` · ${order.phone}` : ""}
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate text-sm">{order.rooms.join(", ") || "Chưa có phòng"}</span>
        <span className="block truncate text-xs text-muted-foreground">{order.branch ?? "—"}</span>
      </span>
      <span className="hidden text-sm tabular-nums md:block">{formatMoney(order.amount)}</span>
      <span className="hidden items-center gap-3 md:flex">
        <span className="min-w-0 text-sm tabular-nums">
          <span className="flex items-baseline gap-2">
            <span className="whitespace-nowrap">{dateTime(order.checkinAt)}</span>
            {timing.text && (
              <span
                className={cn(
                  "text-xs whitespace-nowrap",
                  timing.urgent ? "font-medium text-destructive" : "text-muted-foreground",
                )}
              >
                {timing.text}
              </span>
            )}
          </span>
          <span className="block text-xs text-muted-foreground">
            Trả {dateTime(order.checkoutAt)}
          </span>
        </span>
        {!order.cancelled && order.checkinAt && (
          <ProgressBar value={timing.progress} className="shrink-0" />
        )}
      </span>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {order.payment ? (PAYMENT_LABEL[order.payment] ?? order.payment) : "—"}
      </span>
      <StatusPill tone={status.tone}>{status.label}</StatusPill>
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
