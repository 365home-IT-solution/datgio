"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { brandFont } from "@/config/fonts";
import { StatusPill } from "@/features/admin/components/list-ui";
import { MediaDetailForm } from "@/features/admin/components/media-detail-form";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import type { MediaListItem } from "@/types/admin";

/** Ngăn chi tiết ảnh (phải trên máy tính, dưới trên điện thoại), giống ngăn chi tiết chấm SEO. */
export function MediaDetailDrawer({
  item,
  open,
  onOpenChange,
}: {
  item: MediaListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();

  return (
    <Drawer direction={isMobile ? "bottom" : "right"} open={open} onOpenChange={onOpenChange}>
      {/* Render qua portal, nằm ngoài layout admin nên phải tự gắn font */}
      <DrawerContent className={cn(brandFont.className, "sm:max-w-md")}>
        {item && (
          <>
            <DrawerHeader className="gap-2 px-6 pt-6 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left md:gap-2">
              <DrawerTitle className="text-[22px] leading-tight font-semibold break-words">
                {item.originalName ?? item.uuid}
              </DrawerTitle>
              <DrawerDescription className="flex flex-wrap items-center gap-2 text-sm">
                <StatusPill tone={item.isUsed ? "good" : "neutral"}>
                  {item.isUsed ? "Đang dùng" : "Chưa dùng"}
                </StatusPill>
                {item.status === "processing" && <StatusPill tone="warn">Đang xử lý</StatusPill>}
                {item.status === "failed" && <StatusPill tone="bad">Lỗi xử lý</StatusPill>}
              </DrawerDescription>
            </DrawerHeader>
            {/* key: đổi ảnh thì ô nhập khởi tạo lại theo ảnh mới */}
            <MediaDetailForm key={item.id} item={item} onDeleted={() => onOpenChange(false)} />
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
