"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Một dòng chọn được ở kiểu xem Danh sách của lịch (một ngày hoặc một khung giờ). */
export function CalendarRow({
  label,
  title,
  subtitle,
  value,
  selected,
  blocked,
  booked,
  disabled,
  onToggle,
}: {
  /** Nhãn đầy đủ cho trình đọc màn hình */
  label: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  value: React.ReactNode;
  selected: boolean;
  blocked: boolean;
  booked: boolean;
  disabled: boolean;
  onToggle: () => void;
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
        "h-auto min-h-14 w-full justify-between gap-3 rounded-xl px-4 py-2.5 text-left whitespace-normal",
        blocked &&
          "bg-[repeating-linear-gradient(135deg,var(--muted)_0_6px,transparent_6px_12px)] text-muted-foreground",
        booked && "border-primary/40 bg-primary/10",
        selected && "border-foreground bg-foreground text-background hover:bg-foreground/90",
        disabled && "opacity-60",
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{title}</span>
        {subtitle && <span className="text-xs font-normal opacity-70">{subtitle}</span>}
      </span>
      <span className="shrink-0 text-right text-sm">{value}</span>
    </Button>
  );
}
