"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type { MyPermissions } from "@/types/admin";
import {
  activeNavHref,
  adminMobileNav,
  adminNavTree,
  filterNav,
  groupContains,
  isNavGroup,
  type AdminNavGroup,
  type AdminNavLeaf,
  type AdminNavNode,
} from "./nav";

/**
 * Điều hướng admin: `side` là sidebar trong thẻ bo tròn (máy tính) gồm các nhóm thu gọn được, nhiều tầng; mục đang mở là
 * nút viên thuốc đen và nhóm chứa nó tự bung. `bottom` là thanh dưới cùng có biểu tượng (điện thoại) chỉ với các mục chính.
 * Đọc `usePathname` nên nơi dùng phải bọc trong `Suspense`.
 * Liên kết admin đều `prefetch={false}`: Next.js tự tải trước mọi liên kết đang hiển thị, mở một trang đã tạo hàng chục
 * request cùng lúc và vượt hạn mức của nginx (429). Trang admin cần đăng nhập nên tải trước ít lợi.
 */
export function AdminNav({
  variant,
  grants,
  partner = false,
}: {
  variant: "side" | "bottom";
  /** Quyền của tài khoản để ẩn mục không dùng được; bỏ trống thì hiện đủ */
  grants?: MyPermissions;
  /** Tài khoản đối tác: ẩn thêm các trang backend chỉ cho admin */
  partner?: boolean;
}) {
  const tree = grants ? filterNav(adminNavTree, grants, partner) : adminNavTree;
  const mobileNav = grants
    ? adminMobileNav.filter((item) => filterNav([item], grants, partner).length > 0)
    : adminMobileNav;
  const pathname = usePathname();
  const active = activeNavHref(pathname);
  // Người dùng bấm mở / thu gọn một nhóm thì nhớ lựa chọn đó; chưa bấm thì nhóm chứa mục đang mở tự bung
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});

  if (variant === "bottom") {
    return (
      <nav
        aria-label="Quản trị"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 auto-cols-fr grid-flow-col border-t bg-background md:hidden"
      >
        {mobileNav.map((item) => {
          const current = item.href === active;
          const Icon = item.icon;
          return (
            <Link
              prefetch={false}
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] text-muted-foreground",
                current && "font-medium text-primary",
              )}
            >
              {Icon && <Icon aria-hidden className="size-5" />}
              <span className="max-w-full truncate">{item.mobileTitle ?? item.title}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  // Mở sẵn nhóm `defaultOpen` chỉ khi mục đang mở không nằm trong nhóm nào (vd trang Tổng quan)
  const activeInGroup = tree.some((node) => isNavGroup(node) && groupContains(node, active));

  const renderLeaf = (leaf: AdminNavLeaf) => {
    const current = !leaf.external && leaf.href === active;
    const Icon = leaf.icon;
    return (
      <Link
        prefetch={false}
        key={leaf.href}
        href={leaf.href}
        {...(leaf.external && { target: "_blank", rel: "noreferrer" })}
        aria-current={current ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-full px-3 text-[13px] font-medium text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground",
          "h-9",
          current && "bg-foreground text-background hover:bg-foreground hover:text-background",
        )}
      >
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
        <span className="truncate">{leaf.title}</span>
      </Link>
    );
  };

  const renderGroup = (group: AdminNavGroup, depth: number, path: string) => {
    if (group.heading) {
      return (
        <div key={path} className="mt-3 flex flex-col gap-0.5 first:mt-1">
          <p className="px-3 pb-1 text-[10.5px] font-semibold tracking-wide text-muted-foreground uppercase">
            {group.title}
          </p>
          {group.items.map((node) => renderNode(node, depth + 1, path))}
        </div>
      );
    }
    const contains = groupContains(group, active);
    const open = openMap[path] ?? (contains || (!activeInGroup && !!group.defaultOpen));
    const Icon = group.icon;
    return (
      <Collapsible
        key={path}
        open={open}
        onOpenChange={(next) => setOpenMap((current) => ({ ...current, [path]: next }))}
      >
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "group h-9 w-full justify-start gap-2.5 rounded-full px-3 text-[13px] font-medium text-foreground/80 hover:bg-foreground/5 hover:text-foreground",
              contains && "font-semibold text-foreground",
            )}
          >
            {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
            <span className="flex-1 truncate text-left">{group.title}</span>
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90"
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div
            className={cn(
              "mt-1 flex flex-col gap-1",
              // Nhóm chỉ chứa các cột có tiêu đề: không thụt lề để tên mục không bị cắt
              group.items.every(isNavGroup) ? "ml-1" : "ml-5 border-l pl-2",
            )}
          >
            {group.items.map((node) => renderNode(node, depth + 1, path))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  };

  function renderNode(node: AdminNavNode, depth: number, parent: string): React.ReactNode {
    return isNavGroup(node)
      ? renderGroup(node, depth, `${parent}/${node.title}`)
      : renderLeaf(node);
  }

  return (
    <nav aria-label="Quản trị" className="flex flex-col gap-0.5">
      {tree.map((node) => renderNode(node, 0, ""))}
    </nav>
  );
}
