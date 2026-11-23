"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Grid3x3,
  LayoutGrid,
  Rows3,
  Settings,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CalendarListingPicker } from "@/features/partner/dashboard/calendar-listing-picker";
import { CalendarSelectionActions } from "@/features/partner/dashboard/calendar-selection-actions";
import {
  CalendarSettingsSheet,
  type CalendarSetting,
} from "@/features/partner/dashboard/calendar-settings-sheet";
import { CalendarSidePanel } from "@/features/partner/dashboard/calendar-side-panel";
import {
  CalendarViewMenu,
  type CalendarViewOption,
} from "@/features/partner/dashboard/calendar-view-menu";
import { DayListCalendar } from "@/features/partner/dashboard/day-list-calendar";
import { MonthCalendar } from "@/features/partner/dashboard/month-calendar";
import { SlotListCalendar } from "@/features/partner/dashboard/slot-list-calendar";
import { WeekSlotCalendar } from "@/features/partner/dashboard/week-slot-calendar";
import { YearCalendar } from "@/features/partner/dashboard/year-calendar";
import { formatDate, toDateValue } from "@/features/partner/listing-draft";
import { ListingStoreProvider } from "@/features/partner/listing-store";
import {
  addDays,
  blockKey,
  parseDate,
  startOfWeek,
  type Booking,
  type Listing,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { FADE } from "@/features/partner/motion";
import { cn } from "@/lib/utils";

type View = "list" | "month" | "year" | "week";

const DAILY_VIEWS: CalendarViewOption<View>[] = [
  { id: "list", label: "Danh sách", icon: Rows3 },
  { id: "month", label: "Tháng", icon: LayoutGrid },
  { id: "year", label: "Năm", icon: Grid3x3 },
];
const HOURLY_VIEWS: CalendarViewOption<View>[] = [
  { id: "list", label: "Danh sách", icon: Rows3 },
  { id: "week", label: "Tuần", icon: Columns3 },
];

/** Ô đã có khách: theo ngày là mọi đêm từ nhận đến trước trả phòng; theo khung giờ là "ngày|khung". */
function bookedCells(bookings: Booking[], listing: Listing): Map<string, string> {
  const cells = new Map<string, string>();
  for (const booking of bookings) {
    if (booking.listingId !== listing.id || booking.status === "cancelled") continue;
    if (booking.slotId) {
      cells.set(blockKey(booking.checkIn, booking.slotId), booking.guestName);
      continue;
    }
    for (let day = parseDate(booking.checkIn); toDateValue(day) < booking.checkOut;) {
      cells.set(toDateValue(day), booking.guestName);
      day = addDays(day, 1);
    }
  }
  return cells;
}

/**
 * Lịch một bài đăng. Theo ngày: Danh sách / Tháng / Năm; theo khung giờ: Danh sách / Tuần (điện thoại
 * mặc định Danh sách vì lưới tuần phải cuộn ngang). Màn hình rộng có cột cài đặt bên phải; màn hình hẹp
 * dùng nút bánh răng và thanh thao tác cố định phía dưới.
 */
export function ListingCalendar({
  listing,
  listings,
  onPickListing,
}: {
  listing: Listing;
  listings: Listing[];
  onPickListing: (id: string) => void;
}) {
  const bookings = usePartnerStore((state) => state.bookings);
  const setBlocked = usePartnerStore((state) => state.setBlocked);
  const hourly = listing.pricingMode === "hourly";
  const now = new Date();
  const [view, setView] = useState<View>(() => {
    if (!hourly) return "month";
    const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;
    return wide ? "week" : "list";
  });
  const [month, setMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [weekStart, setWeekStart] = useState(() => startOfWeek(now));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [setting, setSetting] = useState<CalendarSetting | null>(null);
  const booked = bookedCells(bookings, listing);
  const views = hourly ? HOURLY_VIEWS : DAILY_VIEWS;

  const toggle = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  };
  const toggleMany = (keys: string[]) => {
    const allIn = keys.every((key) => selected.has(key));
    const next = new Set(selected);
    keys.forEach((key) => (allIn ? next.delete(key) : next.add(key)));
    setSelected(next);
  };
  const shift = (step: number) => {
    if (hourly) {
      setWeekStart(addDays(weekStart, step * 7));
    } else if (view === "year") {
      setMonth({ ...month, year: month.year + step });
    } else {
      const index = month.year * 12 + month.month + step;
      setMonth({ year: Math.floor(index / 12), month: index % 12 });
    }
  };
  const goToday = () => {
    setWeekStart(startOfWeek(new Date()));
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
  };
  const block = (blocked: boolean) => {
    setBlocked(listing.id, [...selected], blocked);
    setSelected(new Set());
  };
  const clear = () => setSelected(new Set());

  const title = hourly
    ? `${formatDate(toDateValue(weekStart))} – ${formatDate(toDateValue(addDays(weekStart, 6)))}`
    : view === "year"
      ? `Năm ${month.year}`
      : `Tháng ${month.month + 1} năm ${month.year}`;
  const period = hourly ? "Tuần" : view === "year" ? "Năm" : "Tháng";

  const gear = (className: string) => (
    <Button
      type="button"
      variant="secondary"
      size="icon-lg"
      className={cn("rounded-full", className)}
      aria-label="Cài đặt giá và ưu đãi"
      onClick={() => setSetting("pricing")}
    >
      <Settings />
    </Button>
  );

  return (
    <ListingStoreProvider
      listingId={listing.id}
      onGoTo={(step) =>
        setSetting(step === "pricing" || step === "pricing-mode" ? "pricing" : null)
      }
    >
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,28rem)] xl:gap-0">
        <section aria-label="Lịch" className="flex min-w-0 flex-col gap-4 xl:py-6 xl:pr-10">
          {/* Điện thoại: chọn bài đăng, kiểu xem, cài đặt */}
          <div className="flex items-center gap-2 md:hidden">
            <CalendarListingPicker listings={listings} value={listing} onChange={onPickListing} />
            <CalendarViewMenu options={views} value={view} onChange={setView} compact />
            {gear("")}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!hourly && view !== "year" ? (
              <h1>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setView("year")}
                  aria-label={`${title}. Xem cả năm để chọn tháng`}
                  className="h-auto gap-2 px-1 py-1 text-2xl font-semibold tracking-tight sm:text-3xl [&_svg]:size-6"
                >
                  {title}
                  <ChevronDown />
                </Button>
              </h1>
            ) : (
              <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
            )}
            <div className="flex items-center gap-2">
              <CalendarViewMenu
                options={views}
                value={view}
                onChange={setView}
                className="max-md:hidden"
              />
              {gear("hidden md:inline-flex xl:hidden")}
              <Button type="button" variant="secondary" className="rounded-full" onClick={goToday}>
                Hôm nay
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                className="rounded-full"
                aria-label={`${period} trước`}
                onClick={() => shift(-1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                className="rounded-full"
                aria-label={`${period} sau`}
                onClick={() => shift(1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>

          <div key={`${view}-${month.year}-${month.month}-${weekStart.getTime()}`} className={FADE}>
            {hourly && view === "week" && (
              <WeekSlotCalendar
                listing={listing}
                weekStart={weekStart}
                selected={selected}
                booked={booked}
                onToggle={toggle}
                onToggleDay={toggleMany}
              />
            )}
            {hourly && view !== "week" && (
              <SlotListCalendar
                listing={listing}
                weekStart={weekStart}
                selected={selected}
                booked={booked}
                onToggle={toggle}
                onToggleDay={toggleMany}
              />
            )}
            {!hourly && view === "year" && (
              <YearCalendar
                listing={listing}
                year={month.year}
                booked={booked}
                onPickMonth={(picked) => {
                  setMonth({ year: month.year, month: picked });
                  setView("month");
                }}
              />
            )}
            {!hourly && view === "list" && (
              <DayListCalendar
                listing={listing}
                year={month.year}
                month={month.month}
                selected={selected}
                booked={booked}
                onToggle={toggle}
              />
            )}
            {!hourly && view !== "year" && view !== "list" && (
              <MonthCalendar
                listing={listing}
                year={month.year}
                month={month.month}
                selected={selected}
                booked={booked}
                onToggle={toggle}
              />
            )}
          </div>
        </section>

        <aside aria-label="Cài đặt lịch" className="hidden xl:block xl:border-l xl:px-10 xl:py-6">
          <CalendarSidePanel
            listing={listing}
            selectedCount={selected.size}
            onOpenSetting={setSetting}
            onBlock={block}
            onClear={clear}
          />
        </aside>
      </div>

      {selected.size > 0 && (
        <CalendarSelectionActions
          variant="bar"
          hourly={hourly}
          count={selected.size}
          onBlock={block}
          onClear={clear}
        />
      )}
      <CalendarSettingsSheet hourly={hourly} tab={setting} onTabChange={setSetting} />
    </ListingStoreProvider>
  );
}
