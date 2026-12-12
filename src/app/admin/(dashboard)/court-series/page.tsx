import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtSeriesForm } from "@/features/admin/components/court-series-form";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDay, formatRange, todayVietnam } from "@/features/admin/court-booking";
import { WEEKDAY_LABELS } from "@/features/admin/unit-slots";
import { formatPhone } from "@/lib/phone";
import type { CourtSeries } from "@/types/admin";

export const metadata: Metadata = { title: "Đặt định kỳ" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "active", label: "Đang chạy" },
  { value: "cancelled", label: "Đã huỷ" },
  { value: "all", label: "Tất cả" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_7rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Đặt định kỳ (như `/recurring-bookings` của 365sport): admin đặt lặp theo tuần cho một sân chơi và khung giờ, quản lý và
 * huỷ theo nhóm. Mỗi buổi là một đơn đặt sân riêng, xem và thu tiền ở trang đơn.
 */
export default async function CourtSeriesPage({ searchParams }: PageProps<"/admin/court-series">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "active";
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, courts, services] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtSeriesList(token, { status, q, page, limit: PAGE_SIZE }),
      api.courts(token, { status: "active", limit: 100 }),
      api.courtServices(token),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const today = todayVietnam();

  const href = (changes: { status?: string; page?: number }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "active") search.set("status", next.status);
    if (q) search.set("q", q);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminCourtSeries}?${text}` : routes.adminCourtSeries;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Đặt định kỳ</h1>
          <p className="truncate text-sm text-muted-foreground">
            Đặt lặp theo tuần cho một sân chơi và khung giờ, quản lý và huỷ theo nhóm.
          </p>
        </div>
        <CourtSeriesForm
          courts={courts.items.map((court) => ({ id: court.id, name: court.name }))}
          services={services
            .filter((service) => service.isActive)
            .map((service) => ({ id: service.id, name: service.name, price: service.price }))}
          today={today}
        />
      </section>

      <ListCard
        label="Danh sách đặt định kỳ"
        toolbar={
          <>
            <form
              action={routes.adminCourtSeries}
              role="search"
              className="relative w-full md:w-72"
            >
              {status !== "active" && <input type="hidden" name="status" value={status} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm chuỗi đặt định kỳ"
                placeholder="Tìm tên hoặc SĐT người đặt"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            <FilterPill
              label="Trạng thái"
              options={STATUSES.map((item) => ({
                label: item.label,
                href: href({ status: item.value, page: 1 }),
                active: item.value === status,
              }))}
            />
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Người đặt", "Sân · sân chơi", "Lịch lặp", "Buổi sắp tới", "Trạng thái"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {q || status !== "active"
              ? "Không có chuỗi nào khớp bộ lọc."
              : "Chưa có chuỗi đặt định kỳ nào. Bấm Tạo đặt định kỳ để bắt đầu."}
          </EmptyRows>
        ) : (
          list.items.map((series) => <SeriesRow key={series.id} series={series} />)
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

function SeriesRow({ series }: { series: CourtSeries }) {
  const cancelled = series.cancelledAt !== null;
  const running = !cancelled && series.counts.upcoming > 0;
  return (
    <TableRow cols={COLS} href={routes.adminCourtSeriesDetail(series.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <Initial name={series.buyer.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{series.buyer.name}</span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">
            {formatPhone(series.buyer.phone)}
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate text-sm">{series.court.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{series.unit.name}</span>
      </span>
      <span className="hidden text-sm tabular-nums md:block">
        {WEEKDAY_LABELS[series.weekday - 1]} · {formatRange(series.startMinute, series.endMinute)}
        <span className="block text-xs text-muted-foreground">{series.counts.total} buổi</span>
      </span>
      <span className="hidden text-sm text-muted-foreground tabular-nums md:block">
        {series.nextDate
          ? `${formatDay(series.nextDate)} (còn ${series.counts.upcoming})`
          : "Không còn"}
      </span>
      <span className="flex justify-end md:justify-start">
        <StatusPill tone={cancelled ? "bad" : running ? "good" : "neutral"}>
          {cancelled ? "Đã huỷ" : running ? "Đang chạy" : "Đã xong"}
        </StatusPill>
      </span>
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
