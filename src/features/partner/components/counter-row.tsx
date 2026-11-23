"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Một dòng tăng/giảm số lượng (số khách, phòng ngủ...). */
export function CounterRow({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-5 last:border-b-0">
      <span className="text-lg">{label}</span>
      <div className="flex items-center gap-3" role="group" aria-label={label}>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          className="rounded-full"
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          aria-label={`Giảm ${label.toLowerCase()}`}
        >
          <Minus />
        </Button>
        <span className="w-8 text-center text-lg tabular-nums" aria-live="polite">
          {value}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          className="rounded-full"
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          aria-label={`Tăng ${label.toLowerCase()}`}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}
