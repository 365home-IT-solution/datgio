"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const parse = (text: string) => Number(text.replace(/\D/g, ""));
const format = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

/**
 * Ô nhập giá (VND). Chỉ áp dụng khi rời ô hoặc nhấn Enter, để lúc đang gõ dở
 * (vd mới gõ "1" của "150.000") danh sách không bị lọc theo số chưa hoàn chỉnh.
 */
export function PriceInput({
  label,
  value,
  onCommit,
  className,
  labelClassName,
  inputClassName,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft !== null && draft.trim() !== "") onCommit(parse(draft));
    setDraft(null);
  };

  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className={cn("text-xs text-muted-foreground", labelClassName)}>{label}</span>
      <span className="relative">
        <Input
          inputMode="numeric"
          value={draft ?? format(value)}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => event.key === "Enter" && commit()}
          className={cn("rounded-full pr-7 pl-3.5 tabular-nums", inputClassName)}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground"
        >
          ₫
        </span>
      </span>
    </label>
  );
}
