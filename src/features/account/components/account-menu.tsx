"use client";

import { CircleUserRound, Heart, MapPin, Menu, Newspaper, ReceiptText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";
import { useAccountStore } from "@/features/account/account-store";
import { signOutAccount, useCustomer } from "@/features/auth/use-account";
import { formatPhone } from "@/lib/phone";

const LINKS = [
  { href: routes.map, label: "Bản đồ sân", icon: MapPin },
  { href: routes.favorites, label: "Sân yêu thích", icon: Heart },
  { href: routes.account, label: "Tài khoản và lịch sử đặt sân", icon: CircleUserRound },
  { href: routes.bookingLookup, label: "Tra cứu đơn đặt sân", icon: ReceiptText },
  { href: routes.blog, label: "Tin tức", icon: Newspaper },
];

/** Nút tròn 40px nền xám như header Airbnb */
const ROUND_BUTTON =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none";

/** Dòng menu kiểu Airbnb: cao 36px, lề 24px, chữ 14px, biểu tượng 16px */
const ITEM =
  "gap-2.5 rounded-none px-6 py-[9px] text-sm leading-[18px] focus:bg-muted focus:text-foreground [&_svg]:size-4";
const SEPARATOR = "mx-6 my-2";

/** Chữ cái đầu của tên gọi (từ cuối trong họ tên tiếng Việt), vd "Nguyễn Văn An" → "A" */
const initial = (name: string) => name.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? "";

/**
 * Góc phải header theo Airbnb (slot `AccountMenu` của `SiteHeader`): nút tài khoản (chưa đăng nhập
 * là biểu tượng người, bấm mở cửa sổ đăng nhập; đã đăng nhập là chữ cái đầu của tên) và nút menu
 * (liên kết chính, khối "Làm đối tác", đăng nhập / đăng xuất).
 */
export function AccountMenu() {
  const { customer: user } = useCustomer();
  const openAuth = useAccountStore((state) => state.openAuth);
  const name = user?.fullName || (user ? formatPhone(user.phone) : "");

  return (
    <div className="flex items-center gap-3">
      {user ? (
        <Link
          href={routes.account}
          prefetch={false}
          aria-label={`Tài khoản của ${name}`}
          className={`${ROUND_BUTTON} bg-foreground text-background`}
        >
          {user.fullName ? (
            initial(user.fullName)
          ) : (
            <CircleUserRound aria-hidden className="size-[18px]" />
          )}
        </Link>
      ) : (
        <Button
          type="button"
          variant="ghost"
          onClick={() => openAuth()}
          aria-label="Đăng nhập hoặc đăng ký"
          className={`${ROUND_BUTTON} p-0 hover:bg-muted [&_svg]:size-[18px]`}
        >
          <CircleUserRound aria-hidden strokeWidth={2} />
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Menu điều hướng chính" className={ROUND_BUTTON}>
          <Menu aria-hidden className="size-4" strokeWidth={2.5} />
        </DropdownMenuTrigger>
        {/* Nội dung render qua portal, nằm ngoài layout (client) nên phải tự gắn font */}
        <DropdownMenuContent
          align="end"
          sideOffset={16}
          className={`${brandFont.className} w-[265px] rounded-[12px] px-0 py-3 shadow-[0_2px_16px_rgb(0_0_0/0.12)] ring-0`}
        >
          {user && (
            <>
              <div className="px-6 py-1">
                <p className="truncate text-sm leading-[18px] font-medium">{name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatPhone(user.phone)}</p>
              </div>
              <DropdownMenuSeparator className={SEPARATOR} />
            </>
          )}
          {LINKS.map(({ href, label, icon: Icon }) => (
            <DropdownMenuItem key={href} asChild className={ITEM}>
              <Link href={href} prefetch={false}>
                <Icon aria-hidden />
                {label}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator className={SEPARATOR} />
          <DropdownMenuItem asChild className={`${ITEM} items-center gap-4 py-1`}>
            <Link href={routes.partner} prefetch={false}>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Làm đối tác</span>
                <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                  Đưa sân của bạn lên datgio.vn để nhận khách đặt lịch trực tuyến.
                </span>
              </span>
              <Image
                src="/icons/type-homestay.webp"
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0 object-contain"
              />
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator className={SEPARATOR} />
          {user ? (
            <DropdownMenuItem onSelect={() => void signOutAccount()} className={ITEM}>
              Đăng xuất
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => openAuth()} className={ITEM}>
              Đăng nhập hoặc đăng ký
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
