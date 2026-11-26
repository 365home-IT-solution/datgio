import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  CourtWeatherEnd,
  CourtWeatherRefundAll,
} from "@/features/admin/components/court-weather-actions";
import { CourtWeatherForm } from "@/features/admin/components/court-weather-form";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDay, formatRange, todayVietnam } from "@/features/admin/court-booking";
import type { CourtWeatherEvent } from "@/types/admin";

export const metadata: Metadata = { title: "Thời tiết" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "active", label: "Đang hiệu lực" },
  { value: "ended", label: "Đã kết thúc" },
  { value: "all", label: "Tất cả" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_7rem_minmax(0,1.3fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Chính sách thời tiết (như `WeatherPolicyService` của 365sport): admin khai báo thời tiết xấu cho một sân trong một khoảng
 * ngày; đơn bị ảnh hưởng được hoàn tiền 100% (cả loạt hoặc từng đơn) hoặc đổi lịch miễn phí. Đơn đã hoàn không nhận sân được.
 */
export default async function CourtWeatherPage({
  searchParams,
}: PageProps<"/admin/court-weather">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "active";
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, courts] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtWeatherList(token, { status, page, limit: PAGE_SIZE }),
      api.courts(token, { status: "active", limit: 100 }),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  const today = todayVietnam();

  const href = (changes: { status?: string; page?: number }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "active") search.set("status", next.status);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminCourtWeather}?${text}` : routes.adminCourtWeather;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Thời tiết xấu</h1>
          <p className="truncate text-sm text-muted-foreground">
            Khai báo mưa, bão cho một sân: đơn bị ảnh hưởng được hoàn tiền 100% hoặc đổi lịch miễn
            phí.
          </p>
        </div>
        <CourtWeatherForm
          courts={courts.items.map((court) => ({ id: court.id, name: court.name }))}
          today={today}
        />
      </section>

      <ListCard
        label="Danh sách sự kiện thời tiết"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href: href({ status: item.value, page: 1 }),
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Sân", "Thời gian", "Lý do", "Đơn bị ảnh hưởng", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {status === "active"
              ? "Chưa có sự kiện thời tiết nào đang hiệu lực."
              : "Không có sự kiện nào khớp bộ lọc."}
          </EmptyRows>
        ) : (
          list.items.map((event) => <WeatherRow key={event.id} event={event} />)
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

function WeatherRow({ event }: { event: CourtWeatherEvent }) {
  const ended = event.endedAt !== null;
  return (
    <TableRow cols={COLS}>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{event.courtName}</span>
        <span className="mt-1 block md:hidden">
          <StatusPill tone={event.active ? "good" : "neutral"}>
            {event.active ? "Đang hiệu lực" : ended ? "Đã kết thúc" : "Đã qua"}
          </StatusPill>
        </span>
      </span>
      <span className="hidden min-w-0 text-sm tabular-nums md:block">
        {event.dateFrom === event.dateTo
          ? formatDay(event.dateFrom)
          : `${formatDay(event.dateFrom)} đến ${formatDay(event.dateTo)}`}
        <span className="block text-xs text-muted-foreground">
          {event.startMinute === 0 && event.endMinute === 1440
            ? "Cả ngày"
            : formatRange(event.startMinute, event.endMinute)}
        </span>
      </span>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {event.reason ?? "Không ghi lý do"}
      </span>
      <span className="hidden text-sm tabular-nums md:block">
        {event.active ? event.affectedBookings : "-"}
      </span>
      <span className="flex flex-wrap items-center justify-end gap-2 md:justify-start">
        {event.active ? (
          <>
            {event.affectedBookings > 0 && (
              <CourtWeatherRefundAll id={event.id} affected={event.affectedBookings} />
            )}
            <CourtWeatherEnd id={event.id} />
          </>
        ) : (
          <StatusPill tone="neutral">{ended ? "Đã kết thúc" : "Đã qua"}</StatusPill>
        )}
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
