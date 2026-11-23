"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { vi } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import {
  isDayBooked,
  shortDate,
  weekdayLabel,
  type BookableRoom,
} from "@/features/booking/room-availability";
import {
  CALENDAR_CLASSES,
  CALENDAR_FORMATTERS,
  CALENDAR_STYLE,
} from "@/features/search/components/date-panel";

const nights = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86_400_000);

/**
 * Lịch tháng của một phòng cho hình thức theo ngày: ngày đã có khách tô xám, ngày đã qua mờ;
 * chọn khoảng nhận – trả, khoảng chứa ngày đã có khách thì chọn lại từ đầu.
 */
export function RoomMonthCalendar({ room, today }: { room: BookableRoom; today: Date }) {
  const [range, setRange] = useState<DateRange | undefined>();
  const booked = (date: Date) => isDayBooked(room, date);
  const { from, to } = range ?? {};

  return (
    <article className="flex flex-col gap-3 rounded-3xl border bg-card p-4 shadow-xs">
      <h3 className="px-1 font-semibold">Phòng {room.name}</h3>
      <Calendar
        mode="range"
        locale={vi}
        selected={range}
        onSelect={setRange}
        excludeDisabled
        disabled={[{ before: today }, booked]}
        modifiers={{ booked }}
        modifiersClassNames={{
          // Ngày bị khoá mặc định mờ cả ô: ngày đã có khách giữ rõ để phân biệt với ngày đã qua
          booked:
            "opacity-100 [&>button]:bg-muted-foreground/60 [&>button]:font-semibold [&>button]:text-background [&>button]:opacity-100",
        }}
        defaultMonth={today}
        showOutsideDays={false}
        classNames={CALENDAR_CLASSES}
        formatters={CALENDAR_FORMATTERS}
        className="w-full rounded-2xl bg-muted/40 p-2"
        style={CALENDAR_STYLE}
      />
      <p className="rounded-full bg-muted/60 px-4 py-2.5 text-sm" aria-live="polite">
        {from && to && nights(from, to) > 0 ? (
          <>
            Nhận <strong>{`${weekdayLabel(from)} ${shortDate(from)}`}</strong> – trả{" "}
            <strong>{`${weekdayLabel(to)} ${shortDate(to)}`}</strong> ({nights(from, to)} đêm)
          </>
        ) : from ? (
          <>
            Nhận <strong>{`${weekdayLabel(from)} ${shortDate(from)}`}</strong>, chọn ngày trả phòng
          </>
        ) : (
          <span className="text-muted-foreground">Chọn ngày nhận phòng</span>
        )}
      </p>
    </article>
  );
}
