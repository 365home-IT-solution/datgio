import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SiteSchema } from "@/components/seo/site-schema";
import { brandFont } from "@/config/fonts";
import { AccountMenu } from "@/features/account/components/account-menu";
import { AuthDialog } from "@/features/account/components/auth-dialog";
import { BookingModeTabs } from "@/features/search/components/booking-mode-tabs";
import { RegionPicker } from "@/features/search/components/region-picker";
import { SearchBar } from "@/features/search/components/search-bar";
import { SearchBarCompact } from "@/features/search/components/search-bar-compact";
import { SearchMobile } from "@/features/search/components/search-mobile";

/** Layout khu vực khách (public website). */
export default function ClientLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={`${brandFont.variable} flex flex-1 flex-col font-brand`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-full focus:bg-background focus:px-4 focus:py-2"
      >
        Bỏ qua điều hướng
      </a>
      <SiteSchema />
      <SiteHeader
        ModeTabs={BookingModeTabs}
        SearchBar={SearchBar}
        SearchCompact={SearchBarCompact}
        SearchMobile={SearchMobile}
        RegionPicker={RegionPicker}
        AccountMenu={AccountMenu}
      />
      <AuthDialog />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
