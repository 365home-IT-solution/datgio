"use client";

import { Check, Globe, MapPin } from "lucide-react";
import { LOCATIONS } from "@/constants/locations";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSearchStore } from "../search-store";

/** Danh sách khu vực để chọn. `onSelect` chạy sau khi chọn (vd đóng khung nổi). */
export function LocationPanel({ onSelect }: { onSelect?: () => void }) {
  const locationSlug = useSearchStore((state) => state.locationSlug);
  const setLocation = useSearchStore((state) => state.setLocation);
  const options = [{ slug: "", name: "Tất cả khu vực" }, ...LOCATIONS];

  return (
    <ul aria-label="Khu vực" className="flex flex-col gap-1">
      {options.map((option) => {
        const selected = option.slug === locationSlug;
        const Icon = option.slug ? MapPin : Globe;
        return (
          <li key={option.slug}>
            <Button
              type="button"
              variant="ghost"
              aria-pressed={selected}
              onClick={() => {
                setLocation(option.slug);
                onSelect?.();
              }}
              className={cn(
                "h-auto w-full justify-start gap-3 rounded-full border-0 p-2 text-left font-normal whitespace-normal transition-colors duration-200 active:translate-y-0",
                selected && "font-medium",
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="flex-1">{option.name}</span>
              {selected && <Check aria-hidden className="size-4 text-primary" />}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
