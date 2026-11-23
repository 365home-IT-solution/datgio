"use client";

import { Search } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dateSummary, guestsLabel, locationLabel } from "../search-params";
import { selectCriteria, useSearchStore } from "../search-store";

/**
 * Thanh tìm kiếm thu gọn (header đã cuộn): tóm tắt tiêu chí đang chọn.
 * Bấm để mở lại thanh tìm kiếm đầy đủ (`data-search-expand`, xử lý ở HeaderShell).
 */
export function SearchBarCompact({ className }: { className?: string }) {
  const criteria = useSearchStore(useShallow(selectCriteria));
  const summary = [
    locationLabel(criteria) ?? "Địa điểm bất kỳ",
    dateSummary(criteria) ?? "Thời gian bất kỳ",
    guestsLabel(criteria) ?? "Thêm khách",
  ];

  return (
    <Button
      type="button"
      variant="ghost"
      data-search-expand
      aria-label={`Mở thanh tìm kiếm: ${summary.join(", ")}`}
      className={cn(
        "h-12 max-w-[640px] justify-start gap-0 rounded-full border-border bg-card bg-clip-border pr-2 pl-6 font-medium shadow-[0_1px_2px_rgb(0_0_0/0.08),0_4px_12px_rgb(0_0_0/0.05)] hover:bg-card active:translate-y-0 dark:hover:bg-card",
        className,
      )}
    >
      {summary.map((item, index) => (
        <span key={index} className="flex min-w-0 items-center">
          {index > 0 && <span aria-hidden className="mx-4 h-5 w-px shrink-0 bg-border" />}
          <span className="truncate">{item}</span>
        </span>
      ))}
      <span className="ml-4 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Search aria-hidden className="size-3.5" strokeWidth={3} />
      </span>
    </Button>
  );
}
