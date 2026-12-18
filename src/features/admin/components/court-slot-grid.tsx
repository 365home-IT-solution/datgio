"use client";

import { ChevronLeft, ChevronRight, Lock, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cellKey } from "@/features/admin/court-booking";
import { useIsMobile } from "@/hooks/use-mobile";
import { DISCOUNT_BORDER, shortMoney } from "@/lib/slot-price";
import { cn } from "@/lib/utils";
import type { CourtCalendar, CourtCalendarCell } from "@/types/admin";

const WEEKDAY = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];

const money = new Intl.NumberFormat("vi-VN");

/** "2026-11-25" → "25-11" */
const shortDate = (date: string) => `${date.slice(8, 10)}-${date.slice(5, 7)}`;

const STATE_LABEL: Record<CourtCalendarCell["state"], string> = {
  free: "còn trống",
  booked: "đã đặt",
  held: "đang được giữ chỗ",
  blocked: "đã khoá",
  past: "đã qua giờ",
};

/** Khung giờ ban ngày dùng biểu tượng mặt trời, buổi tối và đêm dùng mặt trăng */
const isNight = (start: number) => start >= 18 * 60 || start < 5 * 60;

/**
 * Lưới NGÀY × KHUNG GIỜ của một sân chơi, cùng ngôn ngữ với lịch đặt sân của 365sport: cột là các ngày, hàng là
 * khung giờ (mỗi giờ, kèm mặt trời / mặt trăng), mỗi ô có giá. Ô trống bấm để chọn (chọn được nhiều ô, nhiều ngày),
 * ô đã chọn đổi màu, ô đã đặt màu đỏ, ô đang được người khác giữ chỗ màu vàng, ô đã qua giờ xám có ổ khoá.
 * Không có thanh cuộn: hiện đủ mọi khung giờ, đổi nhóm ngày bằng hai nút mũi tên.
 */
export function CourtSlotGrid({
  calendar,
  selected,
  onToggle,
}: {
  calendar: CourtCalendar;
  selected: Set<string>;
  onToggle: (date: string, start: number) => void;
}) {
  const mobile = useIsMobile();
  const pageSize = mobile ? 3 : 7;
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(calendar.dates.length / pageSize));
  const current = Math.min(page, pages - 1);
  const days = calendar.dates.slice(current * pageSize, (current + 1) * pageSize);
  const columns = { gridTemplateColumns: `5.75rem repeat(${days.length}, minmax(0, 1fr))` };

  if (calendar.slots.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">
        Sân chơi này chưa có khung giờ mở cửa hoặc chưa có bảng giá.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          {shortDate(days[0].date)} đến {shortDate(days[days.length - 1].date)}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
            aria-label="Xem các ngày trước"
            className="size-9 rounded-full"
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
            aria-label="Xem các ngày sau"
            className="size-9 rounded-full"
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      <div
        role="grid"
        aria-label={`Lịch khung giờ ${calendar.unit.name}`}
        className="rounded-2xl border p-2"
      >
        <div role="row" className="grid items-end gap-1 pb-2" style={columns}>
          <span className="px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Khung giờ
          </span>
          {days.map((day) => (
            <span
              key={day.date}
              role="columnheader"
              className={cn(
                "flex flex-col items-center leading-tight",
                day.date === calendar.today && "text-primary",
              )}
            >
              <span className="text-sm font-semibold">{WEEKDAY[day.weekday]}</span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {shortDate(day.date)}
              </span>
            </span>
          ))}
        </div>

        {calendar.slots.map((slot) => (
          <div
            key={slot.start}
            role="row"
            className="grid items-center gap-1 border-t py-1"
            style={columns}
          >
            <span
              role="rowheader"
              className="flex flex-col items-center gap-0.5 px-1 text-center text-[11px] leading-tight font-semibold tabular-nums"
            >
              {slot.label}
              {isNight(slot.start) ? (
                <Moon aria-hidden className="size-3 text-indigo-900 dark:text-indigo-300" />
              ) : (
                <Sun aria-hidden className="size-3 text-yellow-500" />
              )}
            </span>
            {days.map((day) => {
              const cell = calendar.cells[day.date]?.[String(slot.start)];
              if (!cell) {
                return (
                  <span
                    key={day.date}
                    aria-hidden
                    className="flex h-11 items-center justify-center rounded-xl bg-muted/40 text-xs text-muted-foreground"
                  >
                    —
                  </span>
                );
              }
              const on = selected.has(cellKey(day.date, slot.start));
              const free = cell.state === "free";
              return (
                <Button
                  key={day.date}
                  type="button"
                  variant="outline"
                  disabled={!free}
                  aria-pressed={free ? on : undefined}
                  title={cell.label ?? undefined}
                  aria-label={`${WEEKDAY[day.weekday]} ${shortDate(day.date)} ${slot.label}${cell.label ? ` (${cell.label})` : ""}, ${
                    free
                      ? `${money.format(Math.max(0, cell.price - (cell.discount ?? 0)))} đồng${(cell.discount ?? 0) > 0 ? ", đang giảm giá" : ""}`
                      : STATE_LABEL[cell.state]
                  }`}
                  onClick={() => onToggle(day.date, slot.start)}
                  className={cn(
                    "h-11 min-w-0 flex-col gap-0 rounded-xl px-1 text-xs font-semibold tabular-nums disabled:opacity-100",
                    free &&
                      !on &&
                      "border-transparent bg-muted/60 text-primary shadow-[inset_0_1px_3px_rgb(0_0_0/0.08)] hover:border-primary",
                    free && !on && (cell.discount ?? 0) > 0 && DISCOUNT_BORDER,
                    on &&
                      "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                    cell.state === "booked" &&
                      "border-destructive/20 bg-destructive/10 text-destructive",
                    cell.state === "held" && "border-warning/40 bg-warning/20 text-foreground",
                    cell.state === "blocked" &&
                      "border-transparent bg-foreground/15 text-muted-foreground",
                    cell.state === "past" &&
                      "border-transparent bg-muted-foreground/45 text-background",
                  )}
                >
                  {cell.state === "past" ? (
                    <Lock aria-hidden className="size-3.5" />
                  ) : cell.state === "booked" ? (
                    <span className="text-[11px]">Đã đặt</span>
                  ) : cell.state === "blocked" ? (
                    <span className="text-[11px]">Đã khoá</span>
                  ) : cell.state === "held" ? (
                    <span className="text-[11px]">Đang giữ</span>
                  ) : (
                    <span className="flex flex-col items-center leading-none">
                      <span>{shortMoney(Math.max(0, cell.price - (cell.discount ?? 0)))}</span>
                      {(cell.discount ?? 0) > 0 && (
                        <span
                          className={cn(
                            "mt-0.5 text-[9px] font-normal line-through",
                            on ? "text-primary-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {shortMoney(cell.price)}
                        </span>
                      )}
                    </span>
                  )}
                </Button>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        {(
          [
            ["bg-muted/60 shadow-[inset_0_1px_3px_rgb(0_0_0/0.08)]", "Còn trống"],
            [DISCOUNT_BORDER, "Đang giảm giá"],
            ["bg-primary", "Đã chọn"],
            ["bg-destructive/15", "Đã đặt"],
            ["bg-warning/30", "Đang giữ chỗ"],
            ["bg-foreground/15", "Đã khoá (bảo trì)"],
            ["bg-muted-foreground/45", "Đã qua giờ"],
          ] as const
        ).map(([swatch, label]) => (
          <li key={label} className="flex items-center gap-2">
            <span aria-hidden className={cn("h-4 w-6 rounded-md", swatch)} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
