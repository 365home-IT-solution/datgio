"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type { AdminNavBadges } from "@/types/admin";
import {
  activeNavHref,
  adminMobileNav,
  adminNavTree,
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
/** Hỏi số việc cần xử lý: khi đổi trang, mỗi 60 giây và khi quay lại tab; lỗi thì giữ số cũ */
function useNavBadges(enabled: boolean, pathname: string) {
  const [badges, setBadges] = useState<AdminNavBadges | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const load = () =>
      fetch("/api/admin/nav-badges", { cache: "no-store", signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<AdminNavBadges>) : null))
        .then((data) => data && setBadges(data))
        .catch(() => {
          // mất mạng tạm thời hoặc đã huỷ: giữ số cũ
        });
    void load();
    const timer = setInterval(() => void load(), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, pathname]);
  return badges;
}

/** Tổng số việc mới cần xử lý của mọi mục (ở mọi tầng) trong một nhóm */
const groupAttention = (group: AdminNavGroup, badges: AdminNavBadges | null): number =>
  group.items.reduce(
    (sum, node) =>
      sum +
      (isNavGroup(node)
        ? groupAttention(node, badges)
        : node.badge
          ? (badges?.[node.badge].attention ?? 0)
          : 0),
    0,
  );

/** Tổng số hiện có; có việc mới (`highlight`) thì đổi sang màu chủ đạo, không thì xám nhạt */
function CountBadge({ count, highlight }: { count: number; highlight: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={highlight ? `${count}, có việc mới cần xử lý` : String(count)}
      className={cn(
        "ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums",
        highlight ? "bg-primary text-primary-foreground" : "bg-foreground/8 text-muted-foreground",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function AdminNav({ variant }: { variant: "side" | "bottom" }) {
  const pathname = usePathname();
  const active = activeNavHref(pathname);
  // Người dùng bấm mở / thu gọn một nhóm thì nhớ lựa chọn đó; chưa bấm thì nhóm chứa mục đang mở tự bung
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const badges = useNavBadges(variant === "side", pathname);

  if (variant === "bottom") {
    return (
      <nav
        aria-label="Quản trị"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 auto-cols-fr grid-flow-col border-t bg-background md:hidden"
      >
        {adminMobileNav.map((item) => {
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
  const activeInGroup = adminNavTree.some(
    (node) => isNavGroup(node) && groupContains(node, active),
  );

  const renderLeaf = (leaf: AdminNavLeaf) => {
    const current = !leaf.external && leaf.href === active;
    const Icon = leaf.icon;
    const count = leaf.badge ? (badges?.[leaf.badge].total ?? 0) : 0;
    const fresh = leaf.badge ? (badges?.[leaf.badge].attention ?? 0) > 0 : false;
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
          fresh && "font-bold text-foreground",
          current && "bg-foreground text-background hover:bg-foreground hover:text-background",
        )}
      >
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
        <span className="truncate">{leaf.title}</span>
        <CountBadge count={count} highlight={fresh} />
      </Link>
    );
  };

  const renderGroup = (group: AdminNavGroup, depth: number, path: string) => {
    if (group.heading) {
      return (
        <div key={path} className="mt-3 flex flex-col gap-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {group.title}
          </p>
          {group.items.map((node) => renderNode(node, depth + 1, path))}
        </div>
      );
    }
    const contains = groupContains(group, active);
    const groupFresh = groupAttention(group, badges);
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
            {!open && <CountBadge count={groupFresh} highlight />}
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90"
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-1 ml-5 flex flex-col gap-1 border-l pl-2">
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
      {adminNavTree.map((node) => renderNode(node, 0, ""))}
    </nav>
  );
}
