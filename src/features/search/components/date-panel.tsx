"use client";

import { getDefaultClassNames } from "react-day-picker";
import { vi } from "react-day-picker/locale";
import { Button, buttonVariants } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { isSameDay, startOfDay } from "../search-params";
import { useSearchStore } from "../search-store";

/**
 * Ô ngày 40px (mặc định của shadcn là 28px, khó bấm trên điện thoại và làm tên tháng xuống dòng) và
 * nền trong suốt để ăn theo khung chứa. Dùng style vì các giá trị này đã có sẵn trong class mặc định
 * của Calendar, thêm class trùng thuộc tính thì không chắc class nào thắng.
 * `--cell-radius` bo tròn hẳn để ngày được chọn là hình tròn.
 */
export const CALENDAR_STYLE = {
  "--cell-size": "2.5rem",
  "--cell-radius": "9999px",
  background: "transparent",
} as React.CSSProperties;

/**
 * Nút chuyển tháng hình tròn. Truyền `classNames` sẽ thay hẳn class mặc định của Calendar,
 * nên dựng lại đủ class gốc rồi thêm `rounded-full`.
 */
const NAV_BUTTON = cn(
  buttonVariants({ variant: "ghost" }),
  "size-(--cell-size) rounded-full p-0 select-none aria-disabled:opacity-50",
);
const RDP_DEFAULTS = getDefaultClassNames();

/** Dải nền nhạt nối hai đầu khoảng ngày; hai đầu là hình tròn đậm do nút ngày vẽ. */
export const CALENDAR_CLASSES: React.ComponentProps<typeof Calendar>["classNames"] = {
  button_previous: cn(NAV_BUTTON, RDP_DEFAULTS.button_previous),
  button_next: cn(NAV_BUTTON, RDP_DEFAULTS.button_next),
  day: "group/day relative aspect-square h-full w-full p-0 text-center select-none",
  // Rê chuột vào ngày: viền tròn; hai đầu khoảng giữ nguyên nền đậm
  day_button:
    "rounded-full border border-transparent bg-transparent enabled:hover:border-primary enabled:hover:bg-transparent data-[range-start=true]:bg-primary data-[range-start=true]:enabled:hover:border-transparent data-[range-start=true]:enabled:hover:bg-primary data-[range-start=true]:enabled:hover:text-primary-foreground data-[range-end=true]:bg-primary data-[range-end=true]:enabled:hover:border-transparent data-[range-end=true]:enabled:hover:bg-primary data-[range-end=true]:enabled:hover:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:enabled:hover:border-transparent data-[selected-single=true]:enabled:hover:bg-primary data-[selected-single=true]:enabled:hover:text-primary-foreground data-[range-middle=true]:bg-muted data-[range-middle=true]:enabled:hover:bg-muted",
  week: "mt-0.5 flex w-full",
  weekday: "flex-1 text-xs font-normal text-muted-foreground select-none",
  today: "font-semibold",
  range_start:
    "relative isolate z-0 bg-linear-to-r from-transparent from-50% to-muted to-50% last:bg-none",
  range_end:
    "relative isolate z-0 bg-linear-to-l from-transparent from-50% to-muted to-50% first:bg-none",
  range_middle: "overflow-hidden bg-muted first:rounded-l-full last:rounded-r-full",
};

export const CALENDAR_FORMATTERS = {
  formatCaption: (month: Date) => `Tháng ${month.getMonth() + 1} năm ${month.getFullYear()}`,
  formatWeekdayName: (weekday: Date) =>
    weekday.getDay() === 0 ? "CN" : `T${weekday.getDay() + 1}`,
};

/**
 * Chọn thời gian theo hình thức đặt phòng:
 * - Theo giờ / qua đêm: một ngày.
 * - Theo ngày: khoảng ngày nhận – trả. Chọn xong khung vẫn mở để người dùng chỉnh lại.
 */
export function DatePanel({
  months = 1,
  fill = false,
}: {
  /** Số tháng hiển thị cạnh nhau */
  months?: number;
  /** Lịch giãn khít bề rộng khung chứa (mỗi ô = 1/7 bề rộng), vd khung tìm kiếm điện thoại */
  fill?: boolean;
}) {
  // Khung chứa là container (@container bên dưới) nên 100cqw = đúng bề rộng khung, không phải đoán
  const calendarStyle = fill
    ? ({ ...CALENDAR_STYLE, "--cell-size": "calc(100cqw / 7)" } as React.CSSProperties)
    : CALENDAR_STYLE;
  const calendarClass = cn("mx-auto", fill && "w-full p-0 [&_button[data-day]]:text-[15px]");
  const mode = useSearchStore((state) => state.mode);
  const checkIn = useSearchStore((state) => state.checkIn);
  const checkOut = useSearchStore((state) => state.checkOut);
  const setDate = useSearchStore((state) => state.setDate);
  const setRange = useSearchStore((state) => state.setRange);
  const clearDates = useSearchStore((state) => state.clearDates);

  const now = new Date();
  const past = { before: startOfDay(now) };
  // Chưa chọn ngày trả: chỉ vẽ vòng tròn ở ngày nhận, chưa có dải nền
  const hasRange = Boolean(checkIn && checkOut && !isSameDay(checkIn, checkOut));

  return (
    <div className={cn("flex flex-col gap-3", fill && "@container")}>
      {mode === "day" ? (
        <Calendar
          mode="range"
          locale={vi}
          numberOfMonths={months}
          disabled={past}
          defaultMonth={checkIn ?? undefined}
          selected={{ from: checkIn ?? undefined, to: checkOut ?? undefined }}
          onSelect={(range) => {
            setRange(range?.from ?? null, range?.to ?? null);
          }}
          showOutsideDays={false}
          classNames={
            hasRange ? CALENDAR_CLASSES : { ...CALENDAR_CLASSES, range_start: "relative" }
          }
          formatters={CALENDAR_FORMATTERS}
          className={calendarClass}
          style={calendarStyle}
        />
      ) : (
        <Calendar
          mode="single"
          locale={vi}
          numberOfMonths={months}
          disabled={past}
          defaultMonth={checkIn ?? undefined}
          selected={checkIn ?? undefined}
          onSelect={(date) => date && setDate(date)}
          showOutsideDays={false}
          classNames={CALENDAR_CLASSES}
          formatters={CALENDAR_FORMATTERS}
          className={calendarClass}
          style={calendarStyle}
        />
      )}
      <div className="flex justify-end px-2">
        <Button
          type="button"
          variant="ghost"
          onClick={clearDates}
          disabled={!checkIn}
          className="h-auto rounded-full border-0 px-3 py-2 underline underline-offset-2 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Xoá ngày
        </Button>
      </div>
    </div>
  );
}
