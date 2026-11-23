"use client";

import { Input } from "@/components/ui/input";
import { MAX_DISCOUNT_PERCENT } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

/** Ô nhập phần trăm giảm (0–90), có hậu tố "%". */
export function PercentInput({
  label,
  value,
  onChange,
  disabled,
  invalid,
  className,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative block w-20 shrink-0", className)}>
      <Input
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={String(value)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "");
          onChange(Math.min(Number(digits || 0), MAX_DISCOUNT_PERCENT));
        }}
        className="h-11 pr-7 text-center text-base font-semibold tabular-nums md:text-base"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-semibold"
      >
        %
      </span>
    </span>
  );
}
