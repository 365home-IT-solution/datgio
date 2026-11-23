"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import { LISTING_STATUSES, type Listing } from "@/features/partner/partner-data";

/** Chọn bài đăng để xem lịch trên điện thoại: nút (ảnh + tên) mở danh sách chọn một rồi "Áp dụng". */
export function CalendarListingPicker({
  listings,
  value,
  onChange,
}: {
  listings: Listing[];
  value: Listing;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(value.id);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setPicked(value.id);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Bài đăng đang xem: ${value.title || "Chưa có tiêu đề"}. Đổi bài đăng`}
          className="h-12 min-w-0 flex-1 justify-start gap-3 rounded-xl px-1 text-base font-semibold"
        >
          <ListingThumb listing={value} className="size-9 rounded-lg" />
          <span className="truncate">{value.title || "Chưa có tiêu đề"}</span>
          <ChevronDown aria-hidden className="shrink-0" />
        </Button>
      </DialogTrigger>
      <BottomDialogContent
        title="Chọn bài đăng"
        full
        footer={
          <Button
            type="button"
            className="h-12 w-full rounded-xl text-base"
            onClick={() => {
              onChange(picked);
              setOpen(false);
            }}
          >
            Áp dụng
          </Button>
        }
      >
        <ToggleGroup
          type="single"
          value={picked}
          onValueChange={(id) => id && setPicked(id)}
          aria-label="Bài đăng"
          className="flex w-full flex-col items-stretch gap-0 divide-y rounded-2xl border"
        >
          {listings.map((listing) => (
            <ToggleGroupItem
              key={listing.id}
              value={listing.id}
              className="h-auto justify-start gap-4 rounded-none p-4 text-left whitespace-normal first:rounded-t-2xl last:rounded-b-2xl data-[state=on]:bg-muted"
            >
              <ListingThumb listing={listing} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-medium">{listing.title || "Chưa có tiêu đề"}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {LISTING_STATUSES.find((status) => status.id === listing.status)?.label}
                </span>
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </BottomDialogContent>
    </Dialog>
  );
}
