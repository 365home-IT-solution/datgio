"use client";

import { Ellipsis, RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { brandFont } from "@/config/fonts";
import {
  MAX_CUSTOM_DAYS,
  REVENUE_RANGES,
  type RangeSpec,
  customDays,
  rangeQueryString,
} from "@/features/admin/revenue-range";

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const daysAgo = (days: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(Date.now() - days * 86_400_000),
  );

/**
 * Cụm chọn kỳ thống kê như giao diện mẫu: các lựa chọn trong khung viên thuốc xám bo tròn (đang chọn nền
 * đen), cuộn ngang khi hẹp, kèm nút tròn "..." mở menu làm mới số liệu. Kỳ lưu vào URL `?range=`; "Tùy chọn" mở hai ô
 * ngày (`&from=&to=`, tối đa một năm).
 */
export function RangeToggle({ value, demo }: { value: RangeSpec; demo?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [custom, setCustom] = useState(value.key === "custom");
  const [from, setFrom] = useState(value.from ?? daysAgo(6));
  const [to, setTo] = useState(value.to ?? today());
  const [error, setError] = useState("");

  const go = (spec: RangeSpec) =>
    router.push(`${pathname}?${rangeQueryString(spec)}${demo ? "&demo=1" : ""}`, {
      scroll: false,
    });

  const apply = () => {
    const days = customDays(from, to);
    if (Number.isNaN(days) || days < 1) return setError("Đến ngày phải sau hoặc bằng từ ngày.");
    if (days > MAX_CUSTOM_DAYS) return setError(`Khoảng ngày tối đa là ${MAX_CUSTOM_DAYS} ngày.`);
    setError("");
    go({ key: "custom", from, to });
  };

  return (
    <div className="flex max-w-full min-w-0 flex-col items-end gap-2">
      <div className="flex max-w-full min-w-0 items-center gap-2">
        <ToggleGroup
          type="single"
          value={custom ? "custom" : value.key}
          // Bấm lại nút đang chọn thì ToggleGroup trả "" → giữ nguyên kỳ hiện tại
          onValueChange={(next) => {
            if (!next) return;
            if (next === "custom") return setCustom(true);
            setCustom(false);
            setError("");
            go({ key: next as RangeSpec["key"] });
          }}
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
          <DropdownMenuContent
            align="end"
            className={`${brandFont.className} w-52 rounded-2xl p-2`}
          >
            <DropdownMenuItem className="rounded-lg" onSelect={() => router.refresh()}>
              <RefreshCw aria-hidden />
              Làm mới số liệu
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {custom && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
          className="flex flex-wrap items-center justify-end gap-2 text-sm"
        >
          <label className="flex items-center gap-2 text-muted-foreground">
            Từ
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
              aria-label="Từ ngày"
              className="h-10 w-40 rounded-xl"
            />
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            Đến
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
              aria-label="Đến ngày"
              className="h-10 w-40 rounded-xl"
            />
          </label>
          <Button
            type="submit"
            className="h-10 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
          >
            Áp dụng
          </Button>
          {error && (
            <p role="alert" className="w-full text-right text-xs text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
