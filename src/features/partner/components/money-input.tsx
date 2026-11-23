"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const format = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

/** Ô nhập giá VND, tự thêm dấu chấm hàng nghìn. Để trống = `null`. */
export function MoneyInput({
  label,
  value,
  onChange,
  placeholder,
  className,
  inputClassName,
}: {
  label: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <span className={cn("relative block", className)}>
      <Input
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={value ? format(value) : ""}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 10);
          onChange(digits ? Number(digits) : null);
        }}
        className={cn("h-11 pr-8 text-base tabular-nums md:text-base", inputClassName)}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
      >
        ₫
      </span>
    </span>
  );
}
