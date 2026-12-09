"use client";

import { Calendar, ChevronRight, EllipsisVertical, List } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { boardOverview } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { routes } from "@/constants/routes";
import { formatMoney } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { BoardOrder, BoardOverview, BoardSegment, BoardUnit } from "@/types/admin";
import { CourtBoardCalendar } from "./court-board-calendar";
import {
  BoardOrderDialog,
  BoardPricingDialog,
  BoardSegmentDialog,
  BoardStatsDialog,
} from "./court-board-dialogs";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { StatusPill } from "./list-ui";

const POLL_MS = 30_000;

type TimeTab = "all" | BoardSegment;
const TIME_TABS: { value: TimeTab; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang chơi" },
  { value: "today", label: "Hôm nay" },
  { value: "upcoming", label: "Sắp tới" },
  { value: "overdue", label: "Quá hạn" },
];

const TONE: Record<string, "warn" | "good" | "dark" | "bad" | "neutral"> = {
  pending: "warn",
  confirmed: "good",
  completed: "dark",
  cancelled: "bad",
  no_show: "neutral",
};

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Khối "Tình trạng sân · Lịch sân" ở Tổng quan (như Dashboard của 365sport): chế độ Danh sách xem đơn theo từng sân chơi,
 * chế độ Lịch là lưới khung giờ × ngày nhiều sân để thao tác nhanh. Tự hỏi lại backend mỗi 30 giây khi tab đang mở.
 */
export function CourtBoard({ initial }: { initial: BoardOverview }) {
  const [overview, setOverview] = useState(initial);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [time, setTime] = useState<TimeTab>("all");
  const [courtFilter, setCourtFilter] = useState<number | "all">("all");
  const [openOrder, setOpenOrder] = useState<number | null>(null);
  const [segmentOpen, setSegmentOpen] = useState(false);
  const [stats, setStats] = useState<{ id: number; name: string; editHref: string } | null>(null);
  const [pricing, setPricing] = useState<{ id: number; name: string; pricesHref: string } | null>(
    null,
  );
  const [version, setVersion] = useState(0);

  const refresh = useCallback(async () => {
    const result = await boardOverview().catch(() => null);
    if (result?.ok) setOverview(result.data);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const nowRows = useMemo(
    () =>
      overview.units.flatMap((unit) =>
        unit.orders
          .filter((order) => order.segment === "active" || order.segment === "today")
          .map((order) => ({ unitName: unit.name, courtName: unit.courtName, order })),
      ),
    [overview.units],
  );

  const visibleUnits = overview.units.filter(
    (unit) => courtFilter === "all" || unit.courtId === courtFilter,
  );
  const countOf = (tab: TimeTab) =>
    visibleUnits.reduce(
      (sum, unit) =>
        sum +
        (tab === "all" ? unit.orders.length : unit.orders.filter((o) => o.segment === tab).length),
      0,
    );
  const cards = visibleUnits
    .map((unit) => ({
      unit,
      orders: time === "all" ? unit.orders : unit.orders.filter((order) => order.segment === time),
    }))
    .filter(({ orders }) => time === "all" || orders.length > 0);

  const { totals } = overview;
  return (
    <section
      aria-labelledby="court-board-heading"
      className="flex flex-col gap-4 rounded-3xl bg-background p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
            — Tình trạng sân · {dmy(overview.today)}
          </p>
          <h2 id="court-board-heading" className="text-xl font-semibold">
            Lịch sân
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary tabular-nums">
            {totals.units} sân
          </span>
          {totals.active + totals.today > 0 && (
            <Button
              type="button"
              className="h-8 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              onClick={() => setSegmentOpen(true)}
            >
              {totals.active} đang chơi · {totals.today} hôm nay
            </Button>
          )}
          <div role="tablist" aria-label="Cách hiển thị" className="flex rounded-full border p-0.5">
            {(
              [
                ["list", "Danh sách", List],
                ["calendar", "Lịch", Calendar],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  view === value
                    ? "bg-muted font-semibold shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon aria-hidden className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {view === "calendar" ? (
        <CourtBoardCalendar
          courts={overview.courts}
          version={version}
          onOpenOrder={setOpenOrder}
          onPricing={setPricing}
          onStats={setStats}
        />
      ) : (
        <>
          <div role="tablist" aria-label="Lọc theo thời gian" className="flex flex-wrap gap-2">
            {TIME_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={time === tab.value}
                onClick={() => setTime(tab.value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm transition-colors",
                  time === tab.value
                    ? "border-foreground bg-foreground text-background"
                    : "hover:bg-muted/70",
                )}
              >
                {tab.label}
                {countOf(tab.value) > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs tabular-nums",
                      time === tab.value ? "bg-background/20" : "bg-muted",
                    )}
                  >
                    {countOf(tab.value)}
                  </span>
                )}
              </button>
            ))}
          </div>
          <DragScrollRow role="tablist" label="Lọc theo cơ sở" className="pb-1">
            {(
              [
                { id: "all" as const, name: "Tất cả", orderCount: totals.orders, newCount: 0 },
                ...overview.courts,
              ] as const
            ).map((court) => (
              <button
                key={court.id}
                type="button"
                role="tab"
                aria-selected={courtFilter === court.id}
                onClick={() => setCourtFilter(court.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                  courtFilter === court.id
                    ? "border-foreground bg-foreground text-background"
                    : "hover:bg-muted/70",
                )}
              >
                {court.name}
                {court.orderCount > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs tabular-nums",
                      courtFilter === court.id
                        ? "bg-background/20"
                        : court.newCount > 0
                          ? "bg-primary/15 text-primary"
                          : "bg-muted",
                    )}
                  >
                    {court.orderCount}
                  </span>
                )}
              </button>
            ))}
          </DragScrollRow>

          {cards.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {time === "all" ? "Chưa có sân chơi nào." : "Không có đơn ở chế độ xem này."}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {cards.map(({ unit, orders }) => (
                <UnitCard
                  key={unit.id}
                  unit={unit}
                  orders={orders}
                  onOpen={setOpenOrder}
                  onPricing={() =>
                    setPricing({
                      id: unit.id,
                      name: unit.name,
                      pricesHref: routes.adminPriceBoards,
                    })
                  }
                  onStats={() =>
                    setStats({
                      id: unit.id,
                      name: unit.name,
                      editHref: routes.adminCourt(unit.courtId),
                    })
                  }
                />
              ))}
            </ul>
          )}
        </>
      )}

      <BoardOrderDialog
        key={`order-${openOrder}`}
        bookingId={openOrder}
        onClose={() => setOpenOrder(null)}
        onNoteSaved={() => {
          setVersion((current) => current + 1);
          void refresh();
        }}
      />
      <BoardSegmentDialog
        open={segmentOpen}
        rows={nowRows}
        onClose={() => setSegmentOpen(false)}
        onOpenOrder={(id) => {
          setSegmentOpen(false);
          setOpenOrder(id);
        }}
      />
      <BoardStatsDialog key={`stats-${stats?.id}`} unit={stats} onClose={() => setStats(null)} />
      <BoardPricingDialog
        key={`pricing-${pricing?.id}`}
        unit={pricing}
        onClose={() => setPricing(null)}
        onSaved={() => setVersion((current) => current + 1)}
      />
    </section>
  );
}

function UnitCard({
  unit,
  orders,
  onOpen,
  onPricing,
  onStats,
}: {
  unit: BoardUnit;
  orders: BoardOrder[];
  onOpen: (id: number) => void;
  onPricing: () => void;
  onStats: () => void;
}) {
  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-2xl border p-3",
        unit.activeCount > 0 && "border-primary/50 bg-primary/5",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{unit.name}</p>
          <p className="truncate text-xs text-muted-foreground">{unit.courtName}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs tabular-nums",
              orders.length ? "bg-muted font-medium" : "text-muted-foreground",
            )}
          >
            {orders.length > 0 ? `${orders.length} đơn` : "Trống"}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Thao tác nhanh ${unit.name}`}
              className="flex size-8 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <EllipsisVertical aria-hidden className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link prefetch={false} href={routes.adminCourt(unit.courtId)}>
                  Xem sân
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onPricing}>Giá sân</DropdownMenuItem>
              <DropdownMenuItem onSelect={onStats}>Thống kê</DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  prefetch={false}
                  href={`${routes.adminCourtBookingNew}?${new URLSearchParams({ court: String(unit.courtId), unit: String(unit.id) }).toString()}`}
                >
                  Tạo đơn
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  prefetch={false}
                  href={`${routes.adminCourtBookingCalendar}?court=${unit.courtId}`}
                >
                  Khoá khung giờ (Lịch sân)
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {orders.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">Không có đơn</p>
      ) : (
        <ul className="flex max-h-72 [scrollbar-width:none] flex-col gap-1.5 overflow-y-auto [&::-webkit-scrollbar]:hidden">
          {orders.map((order) => (
            <li key={order.bookingId}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpen(order.bookingId)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpen(order.bookingId);
                  }
                }}
                className={cn(
                  "flex cursor-pointer flex-col gap-1 rounded-xl bg-muted/50 px-3 py-2 text-left hover:bg-muted",
                  order.segment === "overdue" && "bg-destructive/5",
                )}
              >
                <span className="flex items-center gap-2">
                  <StatusPill tone={TONE[order.status] ?? "neutral"}>
                    {order.statusLabel}
                  </StatusPill>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {order.buyerName}
                  </span>
                  {order.isNew && (
                    <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                      Mới
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 flex-1 truncate">
                    {order.checkin}, {order.slotLabels}
                  </span>
                  {order.amount > 0 && (
                    <span className="tabular-nums">{formatMoney(order.amount)}</span>
                  )}
                  <Link
                    prefetch={false}
                    href={routes.adminCourtBooking(order.bookingId)}
                    onClick={(event) => event.stopPropagation()}
                    aria-label={`Xem chi tiết đơn ${order.code}`}
                    className="flex size-6 items-center justify-center rounded-full hover:bg-background"
                  >
                    <ChevronRight aria-hidden className="size-3.5" />
                  </Link>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
