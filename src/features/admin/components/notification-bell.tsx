"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { loadNotifications, readNotification } from "@/app/admin/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import type { NotificationFeed } from "@/types/admin";

const POLL_MS = 60_000;

const ago = (iso: string | null) => {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
};

const LEVEL_CLASS = {
  info: "text-foreground",
  success: "text-primary",
  warning: "text-amber-700",
  danger: "text-destructive",
} as const;

/**
 * Chuông thông báo của admin, đối tác và nhân viên: số chưa đọc hiện bằng chữ cạnh biểu tượng (không dùng chấm), tự làm
 * mới mỗi phút và khi mở danh sách. Bấm một thông báo là đánh dấu đã đọc và mở đường dẫn kèm theo (nếu có).
 */
export function NotificationBell() {
  const router = useRouter();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);

  const refresh = useCallback(() => {
    void loadNotifications()
      .then((next) => {
        if (next) setFeed(next);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const unread = feed?.unread ?? 0;
  const mark = (id: string | null) =>
    void readNotification(id)
      .then((next) => {
        if (next) setFeed(next);
      })
      .catch(() => undefined);

  return (
    <DropdownMenu onOpenChange={(open) => open && refresh()}>
      <DropdownMenuTrigger
        aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
        className="flex h-12 shrink-0 items-center gap-1.5 rounded-full bg-background px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell aria-hidden className="size-4" />
        {unread > 0 && (
          <span className="font-semibold text-primary">{unread > 99 ? "99+" : unread}</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={cn(
          brandFont.className,
          "max-h-[28rem] w-[22rem] overflow-y-auto rounded-2xl p-0",
        )}
      >
        <div className="sticky top-0 flex items-center justify-between border-b bg-popover px-4 py-3">
          <p className="text-sm font-semibold">Thông báo</p>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => mark(null)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Đọc tất cả
            </button>
          )}
        </div>
        {!feed || feed.items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Chưa có thông báo nào.
          </p>
        ) : (
          <ul>
            {feed.items.map((item) => (
              <li key={item.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!item.read) mark(item.id);
                    if (item.url) router.push(item.url);
                  }}
                  className={cn(
                    "flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-muted/60",
                    !item.read && "bg-muted/40",
                  )}
                >
                  <span
                    className={cn(
                      "text-sm",
                      item.read ? "font-medium" : "font-semibold",
                      LEVEL_CLASS[item.level],
                    )}
                  >
                    {item.title}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{item.body}</span>
                  <span className="text-xs text-muted-foreground/80">{ago(item.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
