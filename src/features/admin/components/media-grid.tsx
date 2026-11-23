"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyRows, StatusPill } from "@/features/admin/components/list-ui";
import { MediaDetailDrawer } from "@/features/admin/components/media-detail-drawer";
import { folderLabel, formatBytes, missingAlt, thumbUrl } from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaListItem } from "@/types/admin";

/** Lưới ảnh của thư viện: bấm một ảnh mở ngăn chi tiết (sửa thẻ SEO, xem nơi dùng, xoá). */
export function MediaGrid({ items, empty }: { items: MediaListItem[]; empty: string }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  if (items.length === 0) return <EmptyRows>{empty}</EmptyRows>;

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
        {items.map((item) => {
          const ready = item.status === "completed";
          const src = thumbUrl(item);
          return (
            <li key={item.id}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSelectedId(item.id);
                  setOpen(true);
                }}
                aria-label={`Xem chi tiết ảnh ${item.originalName ?? item.uuid}`}
                className="h-auto w-full flex-col items-stretch gap-3 rounded-2xl p-2 text-left font-normal whitespace-normal hover:bg-muted/70"
              >
                <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-muted">
                  {src && (
                    <Image
                      src={src}
                      alt=""
                      fill
                      unoptimized
                      sizes="(min-width: 1536px) 14rem, (min-width: 1024px) 18vw, 45vw"
                      className={cn(
                        item.folder === "amenities" ? "object-contain p-4" : "object-cover",
                      )}
                    />
                  )}
                  {item.status === "processing" && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Loader2 aria-hidden className="size-6 animate-spin text-foreground/70" />
                    </span>
                  )}
                  {!ready && (
                    <StatusPill
                      tone={item.status === "failed" ? "bad" : "warn"}
                      className="absolute top-2 left-2"
                    >
                      {item.status === "failed" ? "Lỗi" : "Đang xử lý"}
                    </StatusPill>
                  )}
                </span>
                <span className="flex min-w-0 flex-col gap-1 px-1 pb-1">
                  <span className="truncate text-sm font-medium">
                    {item.originalName ?? item.uuid}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {folderLabel(item.folder)}
                    {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                    {item.size > 0 && ready ? ` · ${formatBytes(item.size)}` : ""}
                  </span>
                  {((!item.isUsed && ready) || missingAlt(item)) && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {!item.isUsed && ready && <StatusPill>Chưa dùng</StatusPill>}
                      {missingAlt(item) && <StatusPill tone="warn">Thiếu alt</StatusPill>}
                    </span>
                  )}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>

      <MediaDetailDrawer item={selected} open={open} onOpenChange={setOpen} />
    </>
  );
}
