"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import type { Listing } from "@/features/partner/partner-data";
import { cn } from "@/lib/utils";

/**
 * Cột chọn bài đăng bên trái trang Lịch (máy tính bảng trở lên): ảnh các bài xếp giữa theo chiều cao màn
 * hình và dính theo khi cuộn; nút "›" ở đáy mở rộng cột để hiện tên bài đăng.
 */
export function CalendarListingRail({
  listings,
  value,
  onChange,
}: {
  listings: Listing[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={cn(
        "sticky top-16 hidden h-[calc(100dvh-4rem)] flex-col py-6 md:flex lg:top-20 lg:h-[calc(100dvh-5rem)]",
        expanded ? "w-72" : "w-24",
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-3">
        <ToggleGroup
          type="single"
          spacing={2}
          value={value}
          onValueChange={(id) => id && onChange(id)}
          aria-label="Chọn bài đăng"
          className="flex w-full flex-col items-stretch"
        >
          {listings.map((item) => (
            <ToggleGroupItem
              key={item.id}
              value={item.id}
              aria-label={item.title || "Chưa có tiêu đề"}
              title={item.title}
              className={cn(
                "h-auto shrink-0 gap-3 rounded-2xl border-2 border-transparent p-1 hover:bg-muted data-[state=on]:border-foreground data-[state=on]:bg-transparent",
                expanded ? "justify-start text-left whitespace-normal" : "justify-center",
              )}
            >
              <ListingThumb listing={item} />
              {expanded && (
                <span className="line-clamp-2 min-w-0 flex-1 pr-2 text-sm font-medium">
                  {item.title || "Chưa có tiêu đề"}
                </span>
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className={cn("border-t px-3 pt-4", !expanded && "flex justify-center")}>
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="rounded-full"
          aria-label={expanded ? "Thu gọn danh sách bài đăng" : "Mở rộng danh sách bài đăng"}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronLeft /> : <ChevronRight />}
        </Button>
      </div>
    </div>
  );
}
