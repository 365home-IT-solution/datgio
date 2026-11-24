"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";

export type FilterOption = { label: string; href: string; active?: boolean };

/**
 * Nút lọc dạng viên thuốc có viền như giao diện mẫu: nhãn xám + giá trị đang chọn đậm + mũi tên,
 * bấm mở danh sách lựa chọn. Mỗi lựa chọn là một liên kết (bộ lọc nằm trên URL).
 */
export function FilterPill({
  label,
  options,
  className,
}: {
  label: string;
  options: FilterOption[];
  className?: string;
}) {
  const current = options.find((option) => option.active) ?? options[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Lọc theo ${label.toLowerCase()}: ${current?.label}`}
        className={cn(
          "flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-background px-4 text-sm outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <span className="text-muted-foreground">{label}</span>
        <span className="max-w-40 truncate font-medium">{current?.label}</span>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={`${brandFont.className} max-h-80 w-56 rounded-2xl p-2`}
      >
        {options.map((option) => (
          <DropdownMenuItem
            key={option.label}
            asChild
            className={cn("rounded-lg", option.active && "font-medium")}
          >
            <Link
              prefetch={false}
              href={option.href}
              className="flex w-full items-center justify-between gap-3"
            >
              {option.label}
              {option.active && <Check aria-hidden className="size-4" />}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
