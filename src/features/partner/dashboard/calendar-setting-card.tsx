"use client";

import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Một thẻ cài đặt trong cột phải (bấm để mở bảng Cài đặt ở tab tương ứng). */
export function CalendarSettingCard({
  title,
  lines,
  onOpen,
}: {
  title: string;
  lines: string[];
  onOpen: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      className="h-auto w-full justify-between gap-3 rounded-none border-b px-0 py-5 text-left whitespace-normal hover:bg-transparent"
    >
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-base font-medium">{title}</span>
        {lines.map((line) => (
          <span key={line} className="text-sm font-normal text-muted-foreground">
            {line}
          </span>
        ))}
      </span>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <ChevronRight aria-hidden />
      </span>
    </Button>
  );
}
