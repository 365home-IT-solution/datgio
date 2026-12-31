"use client";

import { CalendarDays, CircleUserRound, House, ListChecks, Store, Tag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";

const NAV = [
  { href: routes.partnerToday, label: "Hôm nay", icon: House },
  { href: routes.partnerCalendar, label: "Lịch sân", icon: CalendarDays },
  { href: routes.partnerBookings, label: "Đơn đặt", icon: ListChecks },
  { href: routes.partnerCourts, label: "Sân của tôi", icon: Store },
  { href: routes.adminCourtCoupons, label: "Mã giảm giá", icon: Tag },
  { href: routes.partnerAccount, label: "Tài khoản", icon: CircleUserRound },
];

/** Điều hướng khu đối tác: `top` giữa header (máy tính), `bottom` thanh dưới cùng (điện thoại) */
export function PortalNav({ variant }: { variant: "top" | "bottom" }) {
  const pathname = usePathname();
  const top = variant === "top";
  return (
    <nav
      aria-label="Khu đối tác"
      className={cn(
        top
          ? "hidden items-center gap-1 md:flex"
          : "fixed inset-x-0 bottom-0 z-40 flex h-16 border-t bg-background md:hidden",
      )}
    >
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              top
                ? "rounded-full px-4 py-2 text-sm font-medium hover:bg-muted"
                : "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
              active ? "text-primary" : "text-muted-foreground",
              top && active && "underline decoration-2 underline-offset-8",
            )}
          >
            {!top && <Icon aria-hidden className="size-5" />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
