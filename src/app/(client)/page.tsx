import { Suspense } from "react";
import {
  SportCategoryTabs,
  SportCategoryTabsSkeleton,
} from "@/features/search/components/sport-category-tabs";
import { HomeAreas } from "@/features/court/components/home-areas";
import { HomeFaq } from "@/features/court/components/home-faq";
import { HomeHowToBook } from "@/features/court/components/home-how-to-book";
import { HomeBookingBoard } from "@/features/court/components/home-booking-board";
import { HomeVenueGrid } from "@/features/court/components/home-venue-grid";
import { HomeVouchers } from "@/features/court/components/home-vouchers";
import { PageSchema } from "@/components/seo/page-schema";
import { routes } from "@/constants/routes";
import { siteConfig } from "@/config/site";
import { getSiteConfig } from "@/services/backend/site-config";
import { pageMetadata } from "@/services/wordpress/seo-pages";
import { HomeBanners } from "./home-banners";

/** SEO trang chủ: WordPress → "SEO trang" có đường dẫn "/". Thiếu thì dùng giá trị trong code. */
export async function generateMetadata() {
  // Thứ tự ưu tiên: "SEO trang" của WordPress, rồi Cài đặt > SEO, rồi giá trị mặc định trong code
  const config = await getSiteConfig();
  return pageMetadata(routes.home, {
    title: config.SEO_TITLE || `Đặt sân thể thao online | ${config.BRAND_NAME || siteConfig.name}`,
    description: config.SEO_DESCRIPTION || siteConfig.description,
    image: config.OG_IMAGE ?? undefined,
    absoluteTitle: true,
  });
}

export default function HomePage() {
  return (
    <>
      {/* Organization/WebSite toàn site nằm ở SiteSchema (layout) */}
      <PageSchema path={routes.home} />

      <section className="mx-auto max-w-[1440px] px-4 pt-6 sm:pt-8" aria-labelledby="home-deals">
        <h2 id="home-deals" className="text-xl font-semibold sm:text-2xl">
          Ưu đãi dành cho bạn
        </h2>
        <HomeBanners className="mt-4 sm:mt-6" />
      </section>

      <section className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" aria-labelledby="room-types">
        <h1 id="room-types" className="text-xl font-semibold sm:text-2xl">
          Đặt sân thể thao online: bạn muốn chơi môn nào?
        </h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          Chọn môn, xem giờ trống và đặt sân pickleball, cầu lông, tennis, bóng đá trực tuyến.
        </p>
        <Suspense fallback={<SportCategoryTabsSkeleton className="mt-4 sm:mt-6" />}>
          <SportCategoryTabs className="mt-4 sm:mt-6" />
        </Suspense>
      </section>

      <Suspense fallback={<div aria-hidden className="mx-auto h-96 max-w-[1440px] px-4" />}>
        <HomeBookingBoard className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
      </Suspense>

      <Suspense fallback={<div aria-hidden className="mx-auto h-96 max-w-[1440px] px-4" />}>
        <HomeVenueGrid className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
      </Suspense>

      <Suspense fallback={null}>
        <HomeVouchers className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
      </Suspense>

      <Suspense fallback={null}>
        <HomeAreas className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
      </Suspense>

      <HomeHowToBook className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />

      <HomeFaq className="mx-auto max-w-[1440px] px-4 py-8 sm:py-12" />
    </>
  );
}
