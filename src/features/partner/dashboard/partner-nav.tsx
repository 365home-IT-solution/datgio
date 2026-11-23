"use client";

import { CalendarDays, House, LayoutList, MessageSquare, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes } from "@/constants/routes";
import { PartnerMenu } from "@/features/partner/dashboard/partner-menu";
import { cn } from "@/lib/utils";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: routes.partnerToday, label: "Hôm nay", icon: House },
  { href: routes.partnerCalendar, label: "Lịch", icon: CalendarDays },
  { href: routes.partnerListings, label: "Bài đăng", icon: LayoutList },
  { href: routes.partnerMessages, label: "Tin nhắn", icon: MessageSquare },
];

/**
 * Điều hướng khu quản lý: `top` là các liên kết giữa header (máy tính), `bottom` là thanh dưới cùng
 * (điện thoại). Đọc `usePathname` nên nơi dùng phải bọc trong `Suspense` (route động chỉ biết lúc chạy).
 */
export function PartnerNav({ variant, unread }: { variant: "top" | "bottom"; unread: number }) {
  const pathname = usePathname();
  const unreadText = (href: string) =>
    href === routes.partnerMessages && unread > 0 ? ` (${unread})` : "";

  if (variant === "top") {
    return (
      <nav aria-label="Quản lý chỗ ở" className="hidden items-center gap-1 md:flex">
        {NAV.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                active && "text-foreground underline decoration-2 underline-offset-8",
              )}
            >
              {item.label + unreadText(item.href)}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Quản lý chỗ ở"
      className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t bg-background md:hidden"
    >
      {NAV.map((item) => {
        const active = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center justify-center gap-1 text-xs text-muted-foreground",
              active && "font-medium text-primary",
            )}
          >
            <Icon aria-hidden className="size-5" />
            {item.label + unreadText(item.href)}
          </Link>
        );
      })}
      <PartnerMenu />
    </nav>
  );
}
