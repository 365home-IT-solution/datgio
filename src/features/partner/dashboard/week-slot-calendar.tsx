"use client";

import { Button } from "@/components/ui/button";
import { CalendarCell } from "@/features/partner/dashboard/calendar-cell";
import { WEEKDAY_HEADERS } from "@/features/partner/dashboard/month-calendar";
import { formatDate, formatPrice, toDateValue } from "@/features/partner/listing-draft";
import {
  addDays,
  blockKey,
  shortPrice,
  slotPriceOn,
  type Listing,
} from "@/features/partner/partner-data";
import { cn } from "@/lib/utils";

/**
 * Lịch tuần cho thuê theo khung giờ: cột là ngày, dòng là khung giờ. Mỗi ô có giá (đã trừ giảm giá
 * đang hiệu lực), trạng thái khoá hoặc đã có khách. Bấm tiêu đề ngày để chọn mọi khung của ngày đó.
 */
export function WeekSlotCalendar({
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
  /** Khoá "ngày|khung giờ" đã có khách → tên khách */
  booked: Map<string, string>;
  onToggle: (key: string) => void;
  onToggleDay: (keys: string[]) => void;
}) {
  const today = toDateValue(new Date());
  const blocked = new Set(listing.blocked);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const slots = [...listing.timeSlots].sort((a, b) => a.start.localeCompare(b.start));

  if (slots.length === 0) {
    return (
      <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">
        Bài đăng chưa có khung giờ. Thêm khung giờ ở mục Mức giá.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[44rem] grid-cols-[7rem_repeat(7,minmax(0,1fr))] gap-1.5">
        <span aria-hidden />
        {days.map((day, index) => {
          const date = toDateValue(day);
          const keys = slots
            .map((slot) => blockKey(date, slot.id))
            .filter((key) => !booked.has(key) && date >= today);
          return (
            <Button
              key={date}
              type="button"
              variant="ghost"
              disabled={keys.length === 0}
              onClick={() => onToggleDay(keys)}
              aria-label={`Chọn mọi khung giờ ngày ${formatDate(date)}`}
              className={cn(
                "h-auto flex-col gap-0 rounded-xl py-1.5 text-xs font-normal text-muted-foreground",
                date === today && "text-foreground",
              )}
            >
              {WEEKDAY_HEADERS[index]}
              <span
                className={cn(
                  "text-base font-semibold text-foreground",
                  date < today && "line-through",
                )}
              >
                {day.getDate()}/{day.getMonth() + 1}
              </span>
            </Button>
          );
        })}
        {slots.map((slot) => (
          <div key={slot.id} className="contents">
            <div className="flex flex-col justify-center pr-2 text-sm">
              <span className="font-medium">{slot.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {slot.start}–{slot.end}
              </span>
            </div>
            {days.map((day) => {
              const date = toDateValue(day);
              const key = blockKey(date, slot.id);
              const price = slotPriceOn(listing, slot, date);
              const isBlocked = blocked.has(key);
              const guest = booked.get(key);
              const past = date < today;
              const state = guest ? `đã có khách ${guest}` : isBlocked ? "đã khoá" : "còn trống";
              return (
                <CalendarCell
                  key={key}
                  label={`${slot.name} ngày ${formatDate(date)}: ${state}${price ? `, giá ${formatPrice(price.price)}` : ""}${price?.percent ? ` (giảm ${price.percent}%)` : ""}`}
                  bottom={
                    guest ??
                    (isBlocked ? (
                      "Khoá"
                    ) : price ? (
                      <span className="flex flex-col">
                        <span className="font-medium">{shortPrice(price.price)}</span>
                        {price.percent > 0 && (
                          <span className="text-xs line-through opacity-70">
                            {shortPrice(price.original)}
                          </span>
                        )}
                      </span>
                    ) : (
                      "—"
                    ))
                  }
                  selected={selected.has(key)}
                  blocked={isBlocked}
                  booked={guest !== undefined}
                  disabled={past || guest !== undefined}
                  onToggle={() => onToggle(key)}
                  className="min-h-16 justify-center sm:min-h-16"
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
