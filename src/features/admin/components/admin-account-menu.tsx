"use client";

import {
  ExternalLink,
  FilePlus2,
  Files,
  Globe,
  House,
  LogOut,
  Menu,
  SearchCheck,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";
import { signOutAccount } from "@/features/auth/use-account";

/** Dòng menu như menu tài khoản của website: cao 36px, lề 24px, chữ 14px, biểu tượng 16px */
const ITEM =
  "gap-2.5 rounded-none px-6 py-[9px] text-sm leading-[18px] focus:bg-muted focus:text-foreground [&_svg]:size-4";
const SEPARATOR = "mx-6 my-2";

/** Chữ cái đầu của tên gọi (từ cuối trong họ tên tiếng Việt), không có tên thì lấy email */
const initial = (name: string | null, login: string) =>
  (name?.trim().split(/\s+/).at(-1) ?? login).charAt(0).toUpperCase();

/**
 * Menu tài khoản góc phải header admin, kiểu Airbnb: nút viên thuốc (biểu tượng menu + chữ cái đầu),
 * mở ra tên / email, lối tắt sang WordPress, xem website và đăng xuất.
 */
export function AdminAccountMenu({
  name,
  login,
  wordpressAdminUrl,
}: {
  name: string | null;
  login: string;
  wordpressAdminUrl: string | null;
}) {
  const wordpressLinks = wordpressAdminUrl
    ? [
        { href: `${wordpressAdminUrl}post-new.php`, label: "Viết bài mới", icon: FilePlus2 },
        { href: `${wordpressAdminUrl}edit.php`, label: "Tất cả bài viết", icon: Files },
        {
          href: `${wordpressAdminUrl}admin.php?page=rank-math`,
          label: "Cài đặt SEO (Rank Math)",
          icon: SearchCheck,
        },
        { href: wordpressAdminUrl, label: "Trang WordPress", icon: Globe },
      ]
    : [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Tài khoản của ${name || login}`}
        className="flex h-11 shrink-0 items-center gap-2.5 rounded-full border bg-background pr-1.5 pl-3.5 transition-shadow hover:shadow-[0_2px_4px_rgb(0_0_0/0.18)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:shadow-[0_2px_4px_rgb(0_0_0/0.18)]"
      >
        <Menu aria-hidden className="size-4" strokeWidth={2.5} />
        <span className="flex size-8 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
          {initial(name, login)}
        </span>
      </DropdownMenuTrigger>
      {/* Nội dung render qua portal, nằm ngoài layout admin nên phải tự gắn font */}
      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className={`${brandFont.className} w-[280px] rounded-[12px] px-0 py-3 shadow-[0_2px_16px_rgb(0_0_0/0.12)] ring-0`}
      >
        <div className="px-6 py-1">
          <p className="truncate text-sm leading-[18px] font-medium">{name || "Quản trị viên"}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{login}</p>
        </div>
        <DropdownMenuSeparator className={SEPARATOR} />
        {wordpressLinks.map(({ href, label, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild className={ITEM}>
            <a href={href} target="_blank" rel="noreferrer">
              <Icon aria-hidden />
              <span className="flex-1">{label}</span>
              <ExternalLink aria-hidden className="text-muted-foreground" />
            </a>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild className={ITEM}>
          <a href={routes.home} target="_blank" rel="noreferrer">
            <House aria-hidden />
            <span className="flex-1">Xem website</span>
            <ExternalLink aria-hidden className="text-muted-foreground" />
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator className={SEPARATOR} />
        <DropdownMenuItem onSelect={() => void signOutAccount(routes.adminLogin)} className={ITEM}>
          <LogOut aria-hidden />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
