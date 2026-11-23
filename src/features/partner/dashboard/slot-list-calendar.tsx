"use client";

import { Button } from "@/components/ui/button";
import { CalendarRow } from "@/features/partner/dashboard/calendar-row";
import { formatDate, formatPrice, toDateValue, WEEKDAYS } from "@/features/partner/listing-draft";
import {
  addDays,
  blockKey,
  slotPriceOn,
  weekdayOf,
  type Listing,
} from "@/features/partner/partner-data";

/**
 * Kiểu xem Danh sách cho thuê theo khung giờ: từng ngày trong tuần, bên dưới là các khung giờ của ngày
 * đó (bỏ ngày đã qua). Dễ thao tác trên điện thoại hơn lưới tuần.
 */
export function SlotListCalendar({
  listing,
  weekStart,
  selected,
  booked,
  onToggle,
  onToggleDay,
}: {
  listing: Listing;
  weekStart: Date;
  selected: Set<string>;
  booked: Map<string, string>;
  onToggle: (key: string) => void;
  onToggleDay: (keys: string[]) => void;
}) {
  const today = toDateValue(new Date());
  const blocked = new Set(listing.blocked);
  const slots = [...listing.timeSlots].sort((a, b) => a.start.localeCompare(b.start));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter(
    (day) => toDateValue(day) >= today,
  );

  if (slots.length === 0 || days.length === 0) {
    return (
      <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">
        {slots.length === 0
          ? "Bài đăng chưa có khung giờ. Thêm khung giờ ở mục Mức giá."
          : "Tuần này đã qua."}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => {
        const date = toDateValue(day);
        const weekday = WEEKDAYS.find((item) => item.id === weekdayOf(day))?.label;
        const free = slots.map((slot) => blockKey(date, slot.id)).filter((key) => !booked.has(key));
        return (
          <section key={date} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">
                {weekday}, {day.getDate()}/{day.getMonth() + 1}
                {date === today && (
                  <span className="font-normal text-muted-foreground"> · Hôm nay</span>
                )}
              </h2>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                disabled={free.length === 0}
                onClick={() => onToggleDay(free)}
                aria-label={`Chọn mọi khung giờ ngày ${formatDate(date)}`}
              >
                Chọn cả ngày
              </Button>
            </div>
            <ul className="flex flex-col gap-2">
              {slots.map((slot) => {
                const key = blockKey(date, slot.id);
                const price = slotPriceOn(listing, slot, date);
                const isBlocked = blocked.has(key);
                const guest = booked.get(key);
                const state = guest ? `đã có khách ${guest}` : isBlocked ? "đã khoá" : "còn trống";
                return (
                  <li key={key}>
                    <CalendarRow
                      label={`${slot.name} ngày ${formatDate(date)}: ${state}${price ? `, giá ${formatPrice(price.price)}` : ""}${price?.percent ? ` (giảm ${price.percent}%)` : ""}`}
                      title={slot.name}
                      subtitle={`${slot.start}–${slot.end}`}
                      value={
                        guest ? (
                          `Khách: ${guest}`
                        ) : isBlocked ? (
                          "Đã khoá"
                        ) : price ? (
                          <span className="flex flex-col items-end">
                            <span className="font-medium">{formatPrice(price.price)}</span>
                            {price.percent > 0 && (
                              <span className="text-xs line-through opacity-70">
                                {formatPrice(price.original)}
                              </span>
                            )}
                          </span>
                        ) : (
                          "—"
                        )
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
          </section>
        );
      })}
    </div>
  );
}
