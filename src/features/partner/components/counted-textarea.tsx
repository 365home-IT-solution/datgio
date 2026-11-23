"use client";

import { useId } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Ô nhập nhiều dòng có giới hạn ký tự và bộ đếm "đã nhập/tối đa". */
export function CountedTextarea({
  label,
  value,
  max,
  onChange,
  className,
}: {
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
  className?: string;
}) {
  const counterId = useId();
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        aria-label={label}
        aria-describedby={counterId}
        value={value}
        maxLength={max}
        onChange={(event) => onChange(event.target.value.slice(0, max))}
        className={cn(
          "rounded-xl border-foreground/30 p-5 text-lg focus-visible:border-foreground md:text-lg",
          className,
        )}
      />
      <p id={counterId} className="text-sm font-medium text-muted-foreground tabular-nums">
        {value.length}/{max}
      </p>
    </div>
  );
}
