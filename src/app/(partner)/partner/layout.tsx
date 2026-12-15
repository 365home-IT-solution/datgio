import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { NotificationBell } from "@/features/admin/components/notification-bell";
import { PortalNav } from "@/features/partner/portal/portal-nav";

/** Khu đối tác của chủ sân: dữ liệu riêng, không index. Từng trang tự kiểm tra đăng nhập. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PartnerDashboardLayout({ children }: LayoutProps<"/partner">) {
  return (
    <div className="flex flex-1 flex-col max-md:pb-16">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={routes.home}
            aria-label={`${siteConfig.name} — trang chủ`}
            className="shrink-0"
          >
            <Image
              src="/logo.webp"
              alt={siteConfig.name}
              width={784}
              height={90}
              priority
              className="h-4 w-auto sm:h-5"
            />
          </Link>
          <Suspense fallback={null}>
            <PortalNav variant="top" />
          </Suspense>
          <span className="flex items-center gap-3">
            <NotificationBell />
            <span className="text-sm font-medium text-muted-foreground">Khu đối tác</span>
          </span>
        </div>
      </header>
      {children}
      <Suspense fallback={null}>
        <PortalNav variant="bottom" />
      </Suspense>
    </div>
  );
}
