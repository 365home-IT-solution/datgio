"use client";

import { CircleUserRound, Compass, House, MapPin, Newspaper } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: routes.home, label: "Trang chủ", icon: House },
  { href: routes.map, label: "Bản đồ", icon: MapPin },
  { href: routes.explore, label: "Khám phá", icon: Compass },
  { href: routes.blog, label: "Nổi bật", icon: Newspaper },
  { href: routes.account, label: "Tài khoản", icon: CircleUserRound },
];

/**
 * Thanh điều hướng dưới cùng trên điện thoại (như bottom-sidebar của 365sport). Mục đang mở đổi màu chữ và nền, không
 * dùng chấm. Trang thu gọn (đăng nhập, thanh toán...) tự có thanh riêng nên ẩn.
 */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden compact-page:hidden"
    >
      <ul className="flex h-16">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === routes.home ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className={cn("rounded-full px-3 py-0.5", active && "bg-primary/10")}>
                  <Icon aria-hidden className="size-5" />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
