import { Suspense } from "react";
import {
  SportCategoryTabs,
  SportCategoryTabsSkeleton,
} from "@/features/search/components/sport-category-tabs";
import { HomeBookingBoard } from "@/features/court/components/home-booking-board";
import { HomeVenueGrid } from "@/features/court/components/home-venue-grid";
import { HomeVouchers } from "@/features/court/components/home-vouchers";
import { PageSchema } from "@/components/seo/page-schema";
import { routes } from "@/constants/routes";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/services/wordpress/seo-pages";
import { HomeBanners } from "./home-banners";

/** SEO trang chủ: WordPress → "SEO trang" có đường dẫn "/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.home, {
    title: siteConfig.name,
    description: siteConfig.description,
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
          Bạn muốn chơi môn nào?
        </h1>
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
        <HomeVouchers className="mx-auto max-w-[1440px] px-4 py-8 sm:py-12" />
      </Suspense>
    </>
  );
}
