"use client";

import { FolderOpen, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { thumbUrl } from "@/features/admin/media";
import { RoomPhotoLibrary } from "./room-photo-library";

export type PickedImage = { id: number; url: string | null };

/** Ô chọn một ảnh từ thư viện media (như ảnh danh mục sân): xem trước, đổi ảnh, bỏ ảnh */
export function ImageField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: PickedImage | null;
  onChange: (image: PickedImage | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-40 items-center justify-center overflow-hidden rounded-xl border bg-muted text-xs text-muted-foreground">
          {value?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh xem trước từ thư viện, kích thước tuỳ ý
            <img src={value.url} alt="" className="size-full object-cover" />
          ) : (
            "Chưa chọn ảnh"
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(true)}
            className="h-11 rounded-xl px-4"
          >
            <FolderOpen aria-hidden />
            {value ? "Đổi ảnh" : "Chọn từ thư viện"}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange(null)}
              className="h-11 rounded-xl px-4"
            >
              <X aria-hidden />
              Bỏ ảnh
            </Button>
          )}
        </div>
      </div>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <RoomPhotoLibrary
        single
        open={open}
        onOpenChange={setOpen}
        existingIds={new Set(value ? [value.id] : [])}
        onPick={(images) => {
          const picked = images[0];
          if (picked) onChange({ id: picked.id, url: thumbUrl(picked) });
        }}
      />
    </div>
  );
}
