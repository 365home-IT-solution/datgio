"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEP_BUTTON = "size-8 rounded-full disabled:opacity-30";

/** Nút − số + tròn kiểu Airbnb, dùng cho số khách và số lượng dịch vụ thêm. */
export function QuantityStepper({
  value,
  min = 0,
  max,
  label,
  onChange,
}: {
  value: number;
  min?: number;
  max?: number;
  /** Tên đại lượng cho trình đọc màn hình, vd "khách", "Nước suối" */
  label: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Bớt ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className={STEP_BUTTON}
      >
        <Minus aria-hidden />
      </Button>
      <span className="w-5 text-center tabular-nums" aria-live="polite">
        <span className="sr-only">{label}: </span>
        {value}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Thêm ${label}`}
        disabled={max !== undefined && value >= max}
        onClick={() => onChange(value + 1)}
        className={STEP_BUTTON}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
