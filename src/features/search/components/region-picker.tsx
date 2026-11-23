"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { brandFont } from "@/config/fonts";
import { findLocation } from "@/constants/locations";
import { cn } from "@/lib/utils";
import { useSearchStore } from "../search-store";
import { LocationPanel } from "./location-panel";

/** Nút "Khu vực" ở góc phải header: chọn nhanh khu vực tìm kiếm. */
export function RegionPicker({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const locationSlug = useSearchStore((state) => state.locationSlug);
  const name = findLocation(locationSlug)?.name ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={name ? `Khu vực: ${name}` : "Chọn khu vực"}
        className={cn(
          "relative size-10 items-center justify-center rounded-full bg-muted transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none",
          className,
        )}
      >
        <MapPin aria-hidden className="size-4" strokeWidth={2.5} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className={cn(brandFont.className, "w-72 rounded-3xl p-3")}
      >
        <LocationPanel onSelect={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
