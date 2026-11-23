"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SORT_OPTIONS, type SortOption } from "@/features/search/listing";
import { cn } from "@/lib/utils";

/** Chọn cách sắp xếp kết quả tìm kiếm. */
export function SortSelect({
  value,
  onChange,
  className,
}: {
  value: SortOption;
  onChange: (value: SortOption) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as SortOption)}>
      <SelectTrigger
        aria-label="Sắp xếp theo"
        className={cn("h-10 rounded-full bg-card px-3.5", className)}
      >
        <span className="hidden text-muted-foreground sm:inline">Sắp xếp theo:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end" className="rounded-3xl p-1">
        {SORT_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="rounded-full px-3">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
