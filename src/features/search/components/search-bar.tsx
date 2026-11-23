"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import { buildSearchUrl, dateSummary, guestsLabel, locationLabel } from "../search-params";
import { selectCriteria, useSearchStore, type SearchField as FieldId } from "../search-store";
import { DatePanel } from "./date-panel";
import { GuestsPanel } from "./guests-panel";
import { LocationPanel } from "./location-panel";
import { SearchField } from "./search-field";

/** Khung nổi render qua portal (ngoài layout công khai) nên phải tự gắn font. */
const PANEL = `${brandFont.className} rounded-3xl p-4 shadow-[0_8px_28px_rgb(0_0_0/0.16)]`;

const divider = <span aria-hidden className="my-auto h-8 w-px shrink-0 bg-border" />;

/**
 * Thanh tìm kiếm đầy đủ (header chưa cuộn): khu vực · nhận phòng · trả phòng · khách.
 * Mỗi ô mở một khung chọn; nút tìm kiếm chuyển tới trang kết quả với tiêu chí trên URL.
 */
export function SearchBar({ className }: { className?: string }) {
  const router = useRouter();
  const criteria = useSearchStore(useShallow(selectCriteria));
  const activeField = useSearchStore((state) => state.activeField);
  const setActiveField = useSearchStore((state) => state.setActiveField);

  // Cuộn trang thì header thu gọn và thanh này ẩn đi → đóng khung chọn đang mở
  useEffect(() => {
    if (!activeField) return;
    const close = () => setActiveField(null);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [activeField, setActiveField]);

  const toggle = (field: FieldId) => (open: boolean) => setActiveField(open ? field : null);

  return (
    <div
      role="search"
      aria-label="Tìm chỗ ở"
      className={cn(
        "flex h-[66px] w-full max-w-[850px] items-stretch rounded-full border shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_8px_24px_rgb(0_0_0/0.1)] transition-colors duration-200",
        activeField ? "bg-muted" : "bg-card",
        className,
      )}
    >
      <Popover open={activeField === "location"} onOpenChange={toggle("location")}>
        <PopoverTrigger asChild>
          <SearchField
            label="Địa điểm"
            value={locationLabel(criteria)}
            placeholder="Chọn địa điểm"
            active={activeField === "location"}
            className="flex-[1.2]"
          />
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={12} className={cn(PANEL, "w-80")}>
          <LocationPanel onSelect={() => setActiveField("date")} />
        </PopoverContent>
      </Popover>

      {divider}

      <Popover open={activeField === "date"} onOpenChange={toggle("date")}>
        <PopoverTrigger asChild>
          <SearchField
            label="Thời gian"
            value={dateSummary(criteria)}
            placeholder="Thêm thời gian"
            active={activeField === "date"}
            className="flex-[1.3]"
          />
        </PopoverTrigger>
        <PopoverContent align="center" sideOffset={12} className={cn(PANEL, "w-auto")}>
          <DatePanel months={2} />
        </PopoverContent>
      </Popover>

      {divider}

      <Popover open={activeField === "guests"} onOpenChange={toggle("guests")}>
        <PopoverTrigger asChild>
          <SearchField
            label="Khách"
            value={guestsLabel(criteria)}
            placeholder="Thêm khách"
            active={activeField === "guests"}
          />
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={12} className={cn(PANEL, "w-[380px]")}>
          <GuestsPanel />
        </PopoverContent>
      </Popover>

      <div className="flex shrink-0 items-center pr-2 pl-1">
        <Button
          type="button"
          aria-label="Tìm kiếm"
          onClick={() => {
            setActiveField(null);
            router.push(buildSearchUrl(criteria));
          }}
          className="size-12 rounded-full border-0 transition-transform duration-200 hover:scale-105 hover:bg-primary active:translate-y-0 active:scale-95 motion-reduce:transition-none"
        >
          <Search aria-hidden className="size-4" strokeWidth={3} />
        </Button>
      </div>
    </div>
  );
}
