"use client";

import { Input } from "@/components/ui/input";

/** Hai ô ngày "từ – đến" cho thời hạn giảm giá. */
export function DateRangeInputs({
  label,
  from,
  to,
  min,
  onChange,
  disabled,
}: {
  label: string;
  from: string;
  to: string;
  min: string;
  onChange: (range: { from: string; to: string }) => void;
  disabled?: boolean;
}) {
  const invalid = from !== "" && to !== "" && to < from;
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <Input
        type="date"
        aria-label={`${label}: từ ngày`}
        value={from}
        min={min}
        disabled={disabled}
        onChange={(event) => onChange({ from: event.target.value, to })}
        className="h-11 min-w-0 flex-1 text-base md:text-sm"
      />
      <span aria-hidden className="text-muted-foreground">
        –
      </span>
      <Input
        type="date"
        aria-label={`${label}: đến ngày`}
        value={to}
        min={from || min}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange({ from, to: event.target.value })}
        className="h-11 min-w-0 flex-1 text-base md:text-sm"
      />
    </div>
  );
}
