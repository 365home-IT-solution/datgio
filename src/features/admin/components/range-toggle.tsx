"use client";

import { Ellipsis, RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { brandFont } from "@/config/fonts";
import { REVENUE_RANGES } from "@/features/admin/revenue-range";

/**
 * Cụm chọn kỳ thống kê như giao diện mẫu: các lựa chọn trong khung viên thuốc xám bo tròn (đang chọn nền
 * đen), cuộn ngang khi hẹp, kèm nút tròn "..." mở menu làm mới số liệu. Kỳ lưu vào URL `?range=`.
 */
export function RangeToggle({ value, demo }: { value: string; demo?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <div className="flex max-w-full min-w-0 items-center gap-2">
      <ToggleGroup
        type="single"
        value={value}
        // Bấm lại nút đang chọn thì ToggleGroup trả "" → giữ nguyên kỳ hiện tại
        onValueChange={(next) =>
          next &&
          router.push(`${pathname}?range=${next}${demo ? "&demo=1" : ""}`, { scroll: false })
        }
        aria-label="Kỳ thống kê"
        className="min-w-0 [scrollbar-width:none] gap-0.5 overflow-x-auto rounded-full bg-muted p-1 [&::-webkit-scrollbar]:hidden"
      >
        {REVENUE_RANGES.map((range) => (
          <ToggleGroupItem
            key={range.key}
            value={range.key}
            className="h-9 shrink-0 rounded-full px-4 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background"
          >
            {range.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Thao tác khác"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Ellipsis aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={`${brandFont.className} w-52 rounded-2xl p-2`}>
          <DropdownMenuItem className="rounded-lg" onSelect={() => router.refresh()}>
            <RefreshCw aria-hidden />
            Làm mới số liệu
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
