"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Một ô chọn được trên lịch (ngày hoặc khung giờ). Trạng thái thể hiện bằng nền, viền và chữ. */
export function CalendarCell({
  label,
  top,
  bottom,
  struck,
  selected,
  blocked,
  booked,
  today,
  disabled,
  onToggle,
  className,
}: {
  /** Nhãn đầy đủ cho trình đọc màn hình */
  label: string;
  top?: React.ReactNode;
  bottom: React.ReactNode;
  struck?: boolean;
  selected: boolean;
  blocked: boolean;
  booked: boolean;
  today?: boolean;
  disabled: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "h-full min-h-20 w-full flex-col items-start justify-between gap-1 rounded-xl p-2 text-left whitespace-normal max-sm:p-1.5 sm:min-h-24 sm:p-3 xl:min-h-28 xl:rounded-2xl xl:p-4",
        blocked &&
          "bg-[repeating-linear-gradient(135deg,var(--muted)_0_6px,transparent_6px_12px)] text-muted-foreground",
        booked && "border-primary/40 bg-primary/10",
        today && "ring-2 ring-foreground",
        selected && "border-foreground bg-foreground text-background hover:bg-foreground/90",
        disabled && "opacity-60",
        className,
      )}
    >
      {top !== undefined && (
        <span className={cn("text-sm font-semibold sm:text-base", struck && "line-through")}>
          {top}
        </span>
      )}
      <span className="w-full truncate text-[11px] sm:text-sm">{bottom}</span>
    </Button>
  );
}
