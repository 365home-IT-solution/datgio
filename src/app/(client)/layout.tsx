import { Suspense } from "react";
import { BottomNav } from "@/components/site/bottom-nav";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SiteSchema } from "@/components/seo/site-schema";
import { brandFont } from "@/config/fonts";
import { AccountMenu } from "@/features/account/components/account-menu";
import { FloatingContact } from "@/features/court/components/floating-contact";
import { CourtSearchBox } from "@/features/court/components/court-search-box";
import { AuthDialog } from "@/features/account/components/auth-dialog";
import { SitePopupLoader } from "@/features/site-content/site-popup-loader";
import { getPublicContact } from "@/services/backend/catalog";
import { getMenu } from "@/services/backend/public-content";
import { getSiteConfig } from "@/services/backend/site-config";

/** Layout khu vực khách (public website). */
export default async function ClientLayout({ children }: LayoutProps<"/">) {
  const [config, headerMenu, contact] = await Promise.all([
    getSiteConfig(),
    getMenu("header"),
    getPublicContact(),
  ]);
  const maintenance = config.SITE_ACTIVE === "off";
  return (
    <div className={`${brandFont.variable} flex flex-1 flex-col font-brand max-lg:pb-16`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-full focus:bg-background focus:px-4 focus:py-2"
      >
        Bỏ qua điều hướng
      </a>
      <SiteSchema />
      <SiteHeader AccountMenu={AccountMenu} Search={CourtSearchBox} menu={headerMenu} />
      <AuthDialog />
      <main id="main" className="flex-1">
        {maintenance ? (
          <div className="mx-auto max-w-xl px-4 py-24 text-center">
            <h1 className="text-2xl font-semibold">Website đang bảo trì</h1>
            <p className="mt-3 text-muted-foreground">
              Chúng tôi đang nâng cấp hệ thống. Vui lòng quay lại sau ít phút.
            </p>
          </div>
        ) : (
          children
        )}
      </main>
      <SiteFooter />
      <Suspense fallback={null}>
        <SitePopupLoader />
      </Suspense>
      <Suspense fallback={null}>
        <FloatingContact contact={contact} />
      </Suspense>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
