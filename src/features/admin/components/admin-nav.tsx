"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { adminNav, adminNavTools, isAdminNavActive, type AdminNavItem } from "./nav";

/**
 * Điều hướng admin: `side` là sidebar trong thẻ bo tròn (máy tính, mục đang mở là nút viên thuốc đen);
 * `bottom` là thanh dưới cùng có biểu tượng (điện thoại).
 * Đọc `usePathname` nên nơi dùng phải bọc trong `Suspense`.
 * Liên kết admin đều `prefetch={false}`: Next.js tự tải trước mọi liên kết đang hiển thị, mở một trang đã tạo hàng chục
 * request cùng lúc và vượt hạn mức của nginx (429). Trang admin cần đăng nhập nên tải trước ít lợi.
 */
export function AdminNav({ variant }: { variant: "side" | "bottom" }) {
  const pathname = usePathname();

  if (variant === "side") {
    const renderGroup = (label: string, items: AdminNavItem[]) => (
      <div className="flex flex-col gap-1">
        <p className="px-3 pb-0.5 text-[11px] text-muted-foreground">{label}</p>
        {items.map((item) => {
          const active = !item.external && isAdminNavActive(item.href, pathname);
          const Icon = item.icon;
          return (
            <Link
              prefetch={false}
              key={item.href}
              href={item.href}
              {...(item.external && { target: "_blank", rel: "noreferrer" })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-full px-3 text-[13px] font-medium text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground",
                active && "bg-foreground text-background hover:bg-foreground hover:text-background",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {item.title}
            </Link>
          );
        })}
      </div>
    );

    return (
      <nav aria-label="Quản trị" className="flex flex-col gap-4">
        {renderGroup("Quản lý", adminNav)}
        {renderGroup("Công cụ", adminNavTools)}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Quản trị"
      className="fixed inset-x-0 bottom-0 z-40 grid h-16 auto-cols-fr grid-flow-col border-t bg-background md:hidden"
    >
      {adminNav.map((item) => {
        const active = isAdminNavActive(item.href, pathname);
        const Icon = item.icon;
        return (
          <Link
            prefetch={false}
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] text-muted-foreground",
              active && "font-medium text-primary",
            )}
          >
            <Icon aria-hidden className="size-5" />
            <span className="max-w-full truncate">{item.title}</span>
          </Link>
        );
      })}
    </nav>
  );
}
