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
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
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

/** Từng khối của trang chủ. Thứ tự và việc bật hoặc tắt do admin kéo thả ở Cấu hình web > Bố cục trang chủ. */
const SECTIONS: Record<SectionKey<"home">, () => React.ReactNode> = {
  deals: () => (
    <section
      key="deals"
      className="mx-auto max-w-[1440px] px-4 pt-6 sm:pt-8"
      aria-labelledby="home-deals"
    >
      <h2 id="home-deals" className="text-xl font-semibold sm:text-2xl">
        Ưu đãi dành cho bạn
      </h2>
      <HomeBanners className="mt-4 sm:mt-6" />
    </section>
  ),
  // Khối này chứa tiêu đề H1 của trang nên backend không cho ẩn
  sports: () => (
    <section
      key="sports"
      className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12"
      aria-labelledby="room-types"
    >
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
  ),
  booking_board: () => (
    <Suspense
      key="booking_board"
      fallback={<div aria-hidden className="mx-auto h-96 max-w-[1440px] px-4" />}
    >
      <HomeBookingBoard className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
    </Suspense>
  ),
  venue_grid: () => (
    <Suspense
      key="venue_grid"
      fallback={<div aria-hidden className="mx-auto h-96 max-w-[1440px] px-4" />}
    >
      <HomeVenueGrid className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
    </Suspense>
  ),
  vouchers: () => (
    <Suspense key="vouchers" fallback={null}>
      <HomeVouchers className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
    </Suspense>
  ),
  areas: () => (
    <Suspense key="areas" fallback={null}>
      <HomeAreas className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
    </Suspense>
  ),
  how_to_book: () => (
    <HomeHowToBook key="how_to_book" className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" />
  ),
  faq: () => <HomeFaq key="faq" className="mx-auto max-w-[1440px] px-4 py-8 sm:py-12" />,
};

export default async function HomePage() {
  const sections = await getPageSections("home");
  return (
    <>
      {/* Organization/WebSite toàn site nằm ở SiteSchema (layout) */}
      <PageSchema path={routes.home} />
      {/* Chỉ khối câu hỏi có đệm dưới: khối khác nằm cuối thì thêm đệm để không dính chân trang */}
      <div className={sections.at(-1) === "faq" ? undefined : "pb-8 sm:pb-12"}>
        {sections.map((key) => SECTIONS[key]())}
      </div>
    </>
  );
}
