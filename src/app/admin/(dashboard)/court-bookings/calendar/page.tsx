import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtBlockPanel } from "@/features/admin/components/court-block-panel";
import { LiveRefresh } from "@/features/admin/components/live-refresh";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  addDays,
  COURT_BOOKING_STATUS,
  formatDay,
  formatMinute,
  isDate,
  todayVietnam,
} from "@/features/admin/court-booking";
import { DISCOUNT_BORDER, shortMoney } from "@/lib/slot-price";
import { cn } from "@/lib/utils";
import { BackendError } from "@/services/backend/client";
import type { CourtAvailabilityCell, CourtBooking } from "@/types/admin";

export const metadata: Metadata = { title: "Lịch sân" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Màu ô đã đặt theo trạng thái đơn */
const CHIP: Record<string, string> = {
  pending: "bg-warning/25",
  confirmed: "bg-primary/15",
  completed: "bg-foreground/15",
  no_show: "bg-foreground/10",
};

const CELL =
  "flex h-14 min-w-0 flex-col items-center justify-center rounded-xl text-xs tabular-nums";

/**
 * Lịch sân theo ngày: mỗi hàng là một sân chơi, các cột là giờ (30 phút). Ô trống dẫn sang tạo đơn với sân,
 * ngày và giờ đã chọn; ô đã đặt gộp theo khung giờ của đơn và dẫn tới chi tiết đơn.
 */
export default async function CourtCalendarPage({
  searchParams,
}: PageProps<"/admin/court-bookings/calendar">) {
  const params = await searchParams;
  // Ngày hôm nay chỉ tính lúc có request (Cache Components không cho đọc giờ khi prerender)
  await connection();
  const today = todayVietnam();
  const rawDate = one(params.date);
  const date = isDate(rawDate) ? rawDate : today;
  const requested = Number(one(params.court)) || null;

  const courts = await loadAdmin((api, token) =>
    api.courts(token, { status: "active", limit: 100 }),
  );
  const court = courts.items.find((item) => item.id === requested) ?? courts.items[0] ?? null;

  const href = (changes: { court?: number; date?: string }) => {
    const search = new URLSearchParams();
    search.set("court", String(changes.court ?? court?.id ?? ""));
    search.set("date", changes.date ?? date);
    return `${routes.adminCourtBookingCalendar}?${search.toString()}`;
  };

  // Mỗi sân chơi một lưới theo giờ của ngày đang xem (API lưới ngày × khung giờ)
  const [availability, bookings, blocks, units] = court
    ? await loadAdmin(async (api, token) => {
        const detail = await api.court(token, court.id);
        const [calendars, bookings, blocks] = await Promise.all([
          Promise.all(detail.units.map((unit) => api.courtCalendar(court.id, unit.id, date, 1))),
          api.courtBookings(token, { courtId: court.id, date, limit: 100 }),
          // Khoá khung giờ chỉ admin quản lý: đối tác nhận 403 thì bỏ qua khối này, lưới lịch vẫn hiện ô bị khoá
          api.courtBlocks(token, { courtId: court.id }).catch((error: unknown) => {
            if (error instanceof BackendError && error.status === 403) return null;
            throw error;
          }),
        ]);
        const availability = {
          step: 60,
          units: calendars.map((calendar) => ({
            id: calendar.unit.id,
            name: calendar.unit.name,
            cells: calendar.slots.flatMap((slot) => {
              const cell = calendar.cells[date]?.[String(slot.start)];
              return cell
                ? [
                    {
                      start: slot.start,
                      end: slot.end,
                      price: cell.price,
                      discount: cell.discount ?? 0,
                      state: cell.state,
                      label: cell.label,
                    },
                  ]
                : [];
            }),
          })),
        };
        return [
          availability,
          bookings,
          blocks?.items ?? null,
          detail.units.map((unit) => ({ id: unit.id, name: unit.name })),
        ] as const;
      })
    : [null, null, null, null];

  const slots =
    bookings?.items.flatMap((booking) =>
      booking.slots
        .filter((slot) => slot.status === "active" && slot.date === date)
        .map((slot) => ({ booking, slot })),
    ) ?? [];

  // Trục giờ chung của mọi sân chơi (mỗi sân có thể mở cửa khác giờ)
  const step = availability?.step ?? 60;
  const cells = availability?.units.flatMap((unit) => unit.cells) ?? [];
  const from = cells.length ? Math.min(...cells.map((cell) => cell.start)) : 0;
  const to = cells.length ? Math.max(...cells.map((cell) => cell.end)) : 0;
  const count = Math.max(0, Math.round((to - from) / step));
  const columns = { gridTemplateColumns: `repeat(${count}, minmax(3.75rem, 1fr))` };

  return (
    <>
      <LiveRefresh />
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
            <h1 className="truncate text-xl font-semibold">Lịch sân</h1>
            <p className="truncate text-sm text-muted-foreground">
              {court ? court.name : "Chưa có sân nào đang bật"} · {formatDay(date)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {court && (
            <FilterPill
              label="Sân"
              options={courts.items.map((item) => ({
                label: item.name,
                href: href({ court: item.id }),
                active: item.id === court.id,
              }))}
            />
          )}
          <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
            <Link prefetch={false} href={href({ date: addDays(date, -1) })} aria-label="Ngày trước">
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <Button
            asChild
            variant={date === today ? "secondary" : "outline"}
            className="h-10 rounded-full px-4 text-sm"
          >
            <Link prefetch={false} href={href({ date: today })}>
              Hôm nay
            </Link>
          </Button>
          <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
            <Link prefetch={false} href={href({ date: addDays(date, 1) })} aria-label="Ngày sau">
              <ChevronRight aria-hidden />
            </Link>
          </Button>
          <form
            action={routes.adminCourtBookingCalendar}
            className="flex flex-wrap items-center gap-2"
          >
            {court && <input type="hidden" name="court" value={court.id} />}
            <input
              type="date"
              name="date"
              defaultValue={date}
              aria-label="Chọn ngày"
              className="h-10 rounded-full border bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" variant="outline" className="h-10 rounded-full px-4 text-sm">
              Xem
            </Button>
          </form>
          <Button
            asChild
            className="h-10 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link
              prefetch={false}
              href={`${routes.adminCourtBookingNew}?${new URLSearchParams({
                ...(court ? { court: String(court.id) } : {}),
                date: date < today ? today : date,
              }).toString()}`}
            >
              <Plus aria-hidden />
              Tạo đơn
            </Link>
          </Button>
        </div>
      </section>

      <section aria-label="Lịch sân" className="rounded-3xl bg-background p-4 md:p-5">
        {!court ? (
          <p className="px-2 py-10 text-center text-muted-foreground">
            Chưa có sân nào đang bật. Thêm sân ở mục Sân thể thao.
          </p>
        ) : !availability || availability.units.length === 0 ? (
          <p className="px-2 py-10 text-center text-muted-foreground">
            Sân này chưa có sân chơi nào đang bật.
          </p>
        ) : count === 0 ? (
          <p className="px-2 py-10 text-center text-muted-foreground">
            Không có giờ mở cửa vào {formatDay(date)} hoặc sân chưa có bảng giá.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div className="flex min-w-max flex-col gap-3 md:min-w-0">
              <div className="grid items-end gap-1 pl-24" style={columns} aria-hidden>
                {Array.from({ length: count }, (_, i) => {
                  const minute = from + i * step;
                  return (
                    <span key={minute} className="text-xs text-muted-foreground tabular-nums">
                      {minute % 60 === 0 ? formatMinute(minute) : ""}
                    </span>
                  );
                })}
              </div>
              {availability.units.map((unit) => {
                const byStart = new Map(unit.cells.map((cell) => [cell.start, cell]));
                const items: React.ReactNode[] = [];
                for (let i = 0; i < count;) {
                  const start = from + i * step;
                  const cell = byStart.get(start);
                  if (!cell) {
                    items.push(<span key={start} className={cn(CELL, "bg-muted/40")} />);
                    i += 1;
                    continue;
                  }
                  if (cell.state === "booked") {
                    const found = slots.find(
                      ({ slot }) =>
                        slot.unitId === unit.id &&
                        slot.startMinute <= start &&
                        start < slot.endMinute,
                    );
                    const span = found
                      ? Math.max(
                          1,
                          Math.min(count - i, Math.round((found.slot.endMinute - start) / step)),
                        )
                      : 1;
                    items.push(
                      found ? (
                        <BookedChip key={start} booking={found.booking} span={span} />
                      ) : (
                        <span key={start} className={cn(CELL, "bg-foreground/10")}>
                          Đã đặt
                        </span>
                      ),
                    );
                    i += span;
                    continue;
                  }
                  items.push(
                    <FreeOrOther
                      key={start}
                      cell={cell}
                      href={`${routes.adminCourtBookingNew}?${new URLSearchParams({
                        court: String(court.id),
                        date,
                        unit: String(unit.id),
                        start: String(cell.start),
                      }).toString()}`}
                    />,
                  );
                  i += 1;
                }
                return (
                  <div key={unit.id} className="flex items-stretch gap-1">
                    <span className="flex w-24 shrink-0 items-center pr-2 text-sm font-medium">
                      {unit.name}
                    </span>
                    <div className="grid flex-1 gap-1" style={columns}>
                      {items}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <Legend />
      </section>

      {court && units && blocks && (
        <CourtBlockPanel
          courtId={court.id}
          units={units}
          blocks={blocks}
          today={today}
          defaultDate={date}
        />
      )}
    </>
  );
}

function BookedChip({ booking, span }: { booking: CourtBooking; span: number }) {
  const stage = COURT_BOOKING_STATUS[booking.status];
  return (
    <Link
      prefetch={false}
      href={routes.adminCourtBooking(booking.id)}
      title={`${booking.buyer.name} · ${booking.code} · ${stage.label}`}
      style={{ gridColumn: `span ${span}` }}
      className={cn(
        CELL,
        "overflow-hidden px-2 hover:ring-2 hover:ring-foreground/30",
        CHIP[booking.status] ?? "bg-foreground/10",
      )}
    >
      <span className="w-full truncate text-center font-medium">{booking.buyer.name}</span>
      <span className="w-full truncate text-center text-[11px] text-muted-foreground">
        {stage.label}
      </span>
    </Link>
  );
}

function FreeOrOther({ cell, href }: { cell: CourtAvailabilityCell; href: string }) {
  const discount = cell.discount ?? 0;
  const pay = Math.max(0, (cell.price ?? 0) - discount);
  if (cell.state === "free") {
    return (
      <Link
        prefetch={false}
        href={href}
        aria-label={`Tạo đơn lúc ${formatMinute(cell.start)}${cell.price === null ? "" : `, ${shortMoney(pay)}`}${discount > 0 ? ", đang giảm giá" : ""}`}
        className={cn(
          CELL,
          "border border-dashed hover:border-foreground hover:bg-muted",
          discount > 0 && DISCOUNT_BORDER,
        )}
      >
        <span className="font-semibold text-foreground">
          {cell.price === null ? formatMinute(cell.start) : shortMoney(pay)}
        </span>
        {discount > 0 && cell.price !== null && (
          <span className="text-[10px] text-muted-foreground line-through">
            {shortMoney(cell.price)}
          </span>
        )}
      </Link>
    );
  }
  return (
    <span
      className={cn(
        CELL,
        cell.state === "held" && "bg-warning/20",
        cell.state === "blocked" && "bg-foreground/15",
        cell.state === "past" && "bg-muted/60 opacity-60",
      )}
    >
      {cell.state === "held" ? "Đang giữ" : cell.state === "blocked" ? "Đã khoá" : "Đã qua"}
    </span>
  );
}

function Legend() {
  const items = [
    ["border border-dashed", "Trống, bấm để tạo đơn"],
    [DISCOUNT_BORDER, "Đang giảm giá"],
    [CHIP.pending, "Chờ thanh toán"],
    [CHIP.confirmed, "Đã xác nhận"],
    [CHIP.completed, "Hoàn thành"],
    ["bg-warning/20", "Đang giữ chỗ"],
    ["bg-foreground/15", "Đã khoá (bảo trì)"],
  ] as const;
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
      {items.map(([swatch, label]) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden className={cn("h-4 w-6 rounded-md", swatch)} />
          {label}
        </li>
      ))}
    </ul>
  );
}
