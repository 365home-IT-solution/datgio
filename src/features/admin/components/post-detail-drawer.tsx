"use client";

import { Eye, SquarePen } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { brandFont } from "@/config/fonts";
import type { AuditRow } from "@/features/seo/seo-report";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { CheckList } from "./check-list";
import { ScoreBadge } from "./score-badge";

/** Tóm tắt vấn đề của bài bằng chữ: "2 lỗi · 1 cảnh báo · 1 link hỏng" */
export function issueSummary(item: AuditRow): string {
  const parts = [
    item.errors > 0 && `${item.errors} lỗi`,
    item.warnings > 0 && `${item.warnings} cảnh báo`,
    item.brokenLinks > 0 && `${item.brokenLinks} link hỏng`,
    item.noindex && "noindex",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Không có vấn đề";
}

/**
 * Ngăn chi tiết chấm SEO của một bài (phải trên máy tính, dưới trên điện thoại): điểm, từng tiêu chí,
 * nút sửa trong WordPress / xem bài. `children` là phần tử bấm để mở.
 */
export function PostDetailDrawer({
  item,
  children,
}: {
  item: AuditRow;
  children: React.ReactNode;
}) {
  const isMobile = useIsMobile();

  return (
    <Drawer direction={isMobile ? "bottom" : "right"}>
      <DrawerTrigger asChild>{children}</DrawerTrigger>
      {/* Render qua portal, nằm ngoài layout admin nên phải tự gắn font */}
      <DrawerContent className={cn(brandFont.className, "sm:max-w-md")}>
        {/* Căn trái cả khi mở từ dưới lên (mặc định của drawer là căn giữa) */}
        <DrawerHeader className="gap-2 px-6 pt-6 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left md:gap-2">
          <DrawerTitle className="text-[22px] leading-tight font-semibold">
            {item.title}
          </DrawerTitle>
          <DrawerDescription className="text-sm">
            {item.focusKeyword ? `Từ khoá chính: ${item.focusKeyword}` : "Chưa đặt từ khoá chính"}
          </DrawerDescription>
          <div className="mt-2 flex items-center gap-3">
            <ScoreBadge score={item.score} className="h-8 min-w-14 text-sm" />
            <span
              className={cn(
                "text-sm",
                item.errors > 0 || item.brokenLinks > 0
                  ? "text-destructive"
                  : "text-muted-foreground",
              )}
            >
              {issueSummary(item)}
            </span>
          </div>
        </DrawerHeader>
        <div className="overflow-y-auto border-t px-6 py-4 text-sm">
          <CheckList checks={item.checks} className="md:grid-cols-1" />
        </div>
        <DrawerFooter className="flex-row gap-3 border-t px-6 py-4">
          {item.editUrl && (
            <Button asChild className="h-12 flex-1 rounded-xl text-base">
              <a href={item.editUrl} target="_blank" rel="noreferrer">
                <SquarePen aria-hidden />
                Sửa bài
              </a>
            </Button>
          )}
          <Button asChild variant="outline" className="h-12 flex-1 rounded-xl text-base">
            <Link prefetch={false} href={item.viewUrl} target="_blank">
              <Eye aria-hidden />
              Xem bài
            </Link>
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
