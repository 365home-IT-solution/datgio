"use client";

import { CalendarRow } from "@/features/partner/dashboard/calendar-row";
import { formatDate, formatPrice, toDateValue, WEEKDAYS } from "@/features/partner/listing-draft";
import {
  holidayOn,
  monthCells,
  nightlyPrice,
  weekdayOf,
  type Listing,
} from "@/features/partner/partner-data";

/** Kiểu xem Danh sách cho thuê theo ngày: mỗi dòng một đêm trong tháng (bỏ các ngày đã qua). */
export function DayListCalendar({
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
  booked: Map<string, string>;
  onToggle: (key: string) => void;
}) {
  const today = toDateValue(new Date());
  const blocked = new Set(listing.blocked);
  const days = monthCells(year, month).flatMap((date) =>
    date && toDateValue(date) >= today ? [date] : [],
  );

  if (days.length === 0) {
    return (
      <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">
        Tháng này đã qua.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {days.map((date) => {
        const key = toDateValue(date);
        const price = nightlyPrice(listing, key);
        const holiday = holidayOn(listing.daily.holidays, key);
        const isBlocked = blocked.has(key);
        const guest = booked.get(key);
        const weekday = WEEKDAYS.find((day) => day.id === weekdayOf(date))?.label;
        const state = guest ? `đã có khách ${guest}` : isBlocked ? "đã đóng phòng" : "còn trống";
        const notes = [key === today ? "Hôm nay" : "", holiday?.name ?? ""].filter(Boolean);
        return (
          <li key={key}>
            <CalendarRow
              label={`${formatDate(key)}${holiday ? ` (${holiday.name})` : ""}: ${state}${price ? `, giá ${formatPrice(price)}` : ""}`}
              title={`${weekday}, ${date.getDate()}/${date.getMonth() + 1}`}
              subtitle={notes.length ? notes.join(" · ") : undefined}
              value={
                guest
                  ? `Khách: ${guest}`
                  : isBlocked
                    ? "Đóng phòng"
                    : price
                      ? formatPrice(price)
                      : "—"
              }
              selected={selected.has(key)}
              blocked={isBlocked}
              booked={guest !== undefined}
              disabled={guest !== undefined}
              onToggle={() => onToggle(key)}
            />
          </li>
        );
      })}
    </ul>
  );
}
