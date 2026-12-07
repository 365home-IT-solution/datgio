"use client";

import { CircleUserRound, House, IdCard, LogOut, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { PartnerNav } from "@/features/partner/dashboard/partner-nav";
import { ProfileBanner } from "@/features/partner/dashboard/profile-banner";
import { isProfileComplete } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { partnerLabel, signOutAccount, usePartnerAccount } from "@/features/auth/use-account";
import { usePartnerHydrated } from "@/features/partner/use-partner-hydrated";
import { FADE } from "@/features/partner/motion";
import { cn } from "@/lib/utils";

/**
 * Khung khu quản lý của đối tác: header (logo, điều hướng, tài khoản), thanh điều hướng dưới cùng trên
 * điện thoại, nhắc thêm thông tin doanh nghiệp. Chưa đăng nhập thì mời đăng nhập ở trang đăng chỗ ở.
 */
export function PartnerShell({ children }: { children: React.ReactNode }) {
  const hydrated = usePartnerHydrated();
  const { partner } = usePartnerAccount();
  const signedIn = partner !== null;
  const unread = usePartnerStore((state) =>
    state.conversations.reduce((sum, conversation) => sum + conversation.unread, 0),
  );
  const needsProfile = usePartnerStore(
    (state) => state.listings.length > 0 && !isProfileComplete(state.profile),
  );

  const header = (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-background/95 backdrop-blur",
        // Điện thoại: đã đăng nhập thì điều hướng bằng thanh dưới cùng, không cần header
        hydrated && signedIn && "hidden md:block",
      )}
    >
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-12">
        <Link href={routes.home} aria-label={`${siteConfig.name} — trang chủ`} className="shrink-0">
          <Image
            src="/logo.webp"
            alt={siteConfig.name}
            width={784}
            height={90}
            priority
            className="h-4 w-auto sm:h-5 lg:h-6"
          />
        </Link>
        {hydrated && partner && (
          <>
            <Suspense fallback={null}>
              <PartnerNav variant="top" unread={unread} />
            </Suspense>
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" className="hidden h-10 rounded-full px-4 sm:flex">
                <Link href={routes.partner}>
                  <Plus />
                  Tạo bài đăng
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-lg"
                    className="rounded-full"
                    aria-label="Tài khoản"
                  >
                    <CircleUserRound />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="font-normal">
                    <span className="block text-xs text-muted-foreground">Tài khoản đối tác</span>
                    <span className="block truncate font-medium">{partnerLabel(partner)}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={routes.partnerAccount}>
                      <IdCard />
                      Tài khoản và doanh nghiệp
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={routes.partner}>
                      <Plus />
                      Tạo bài đăng mới
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={routes.home}>
                      <House />
                      Về trang chủ datgio.vn
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void signOutAccount()}>
                    <LogOut />
                    Đăng xuất
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        )}
      </div>
    </header>
  );

  if (!hydrated) {
    return (
      <>
        {header}
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-10" aria-busy>
          <Skeleton className="h-9 w-1/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      </>
    );
  }

  if (!signedIn) {
    return (
      <>
        {header}
        <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Đăng nhập khu đối tác</h1>
          <p className="text-muted-foreground">
            Dùng tài khoản đối tác datgio.vn để xem gói dịch vụ, đối soát và tài khoản nhận tiền.
          </p>
          <Button asChild size="lg" className="rounded-full">
            <Link href={routes.partnerLogin}>Đăng nhập</Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <Suspense fallback={null}>
        <ProfileBanner />
      </Suspense>
      {/* Chừa chỗ cho thanh dưới cùng (và thẻ nhắc thông tin doanh nghiệp nằm ngay trên thanh đó) trên điện thoại */}
      <div className={cn("flex flex-1 flex-col md:pb-0", needsProfile ? "pb-44" : "pb-20", FADE)}>
        {children}
      </div>
      <Suspense fallback={null}>
        <PartnerNav variant="bottom" unread={unread} />
      </Suspense>
    </>
  );
}
