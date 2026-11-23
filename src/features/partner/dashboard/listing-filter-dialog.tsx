"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import type { Listing } from "@/features/partner/partner-data";

/**
 * Nút lọc (điện thoại chỉ có biểu tượng) + hộp chọn bài đăng (chọn nhiều). Không chọn bài nào = xem
 * tất cả.
 */
export function ListingFilterDialog({
  listings,
  value,
  onApply,
}: {
  listings: Listing[];
  value: string[];
  onApply: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(value);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setPicked(value);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          className="h-11 rounded-full max-sm:w-11 max-sm:px-0 sm:px-5"
          aria-label={value.length > 0 ? `Lọc bài đăng (đang lọc ${value.length})` : "Lọc bài đăng"}
        >
          <SlidersHorizontal />
          <span className="max-sm:hidden">Lọc</span>
          {value.length > 0 && <span>({value.length})</span>}
        </Button>
      </DialogTrigger>
      <BottomDialogContent
        title="Lọc bài đăng"
        full
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={picked.length === 0}
              onClick={() => setPicked([])}
            >
              Xoá
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl px-6"
              onClick={() => {
                onApply(picked);
                setOpen(false);
              }}
            >
              Áp dụng
            </Button>
          </>
        }
      >
        {listings.length === 0 && (
          <p className="py-6 text-center text-muted-foreground">Bạn chưa có bài đăng nào.</p>
        )}
        {listings.map((listing) => (
          <label
            key={listing.id}
            htmlFor={`filter-${listing.id}`}
            className="flex cursor-pointer items-center gap-4 py-2.5"
          >
            <ListingThumb listing={listing} className="size-12" />
            <span className="flex-1 text-base">{listing.title || "Chưa có tiêu đề"}</span>
            <Checkbox
              id={`filter-${listing.id}`}
              checked={picked.includes(listing.id)}
              onCheckedChange={(checked) =>
                setPicked(
                  checked ? [...picked, listing.id] : picked.filter((id) => id !== listing.id),
                )
              }
              className="size-6 rounded-md [&_svg]:size-4"
            />
          </label>
        ))}
      </BottomDialogContent>
    </Dialog>
  );
}
