"use client";

import { CalendarCell } from "@/features/partner/dashboard/calendar-cell";
import { formatDate, formatPrice, toDateValue } from "@/features/partner/listing-draft";
import {
  holidayOn,
  monthCells,
  nightlyPrice,
  shortPrice,
  type Listing,
} from "@/features/partner/partner-data";

export const WEEKDAY_HEADERS = ["Th 2", "Th 3", "Th 4", "Th 5", "Th 6", "Th 7", "CN"];

/** Lịch tháng cho thuê theo ngày: mỗi ô là một đêm với giá, trạng thái đóng phòng hoặc đã có khách. */
export function MonthCalendar({
  listing,
  year,
  month,
  selected,
  booked,
  onToggle,
}: {
  listing: Listing;
  year: number;
  month: number;
  selected: Set<string>;
  /** Ngày đã có khách → tên khách */
  booked: Map<string, string>;
  onToggle: (key: string) => void;
}) {
  const today = toDateValue(new Date());
  const blocked = new Set(listing.blocked);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-1 border-b pb-2 text-center text-xs text-muted-foreground sm:gap-2 sm:text-sm">
        {WEEKDAY_HEADERS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {monthCells(year, month).map((date, index) => {
          if (!date) return <span key={`empty-${index}`} aria-hidden />;
          const key = toDateValue(date);
          const price = nightlyPrice(listing, key);
          const holiday = holidayOn(listing.daily.holidays, key);
          const isBlocked = blocked.has(key);
          const guest = booked.get(key);
          const past = key < today;
          const state = guest ? `đã có khách ${guest}` : isBlocked ? "đã đóng phòng" : "còn trống";
          return (
            <CalendarCell
              key={key}
              label={`${formatDate(key)}${holiday ? ` (${holiday.name})` : ""}: ${state}${price ? `, giá ${formatPrice(price)}` : ""}`}
              top={date.getDate()}
              struck={past}
              bottom={guest ?? (isBlocked ? "Đóng" : price ? shortPrice(price) : "—")}
              selected={selected.has(key)}
              blocked={isBlocked}
              booked={guest !== undefined}
              today={key === today}
              disabled={past || guest !== undefined}
              onToggle={() => onToggle(key)}
            />
          );
        })}
      </div>
    </div>
  );
}
