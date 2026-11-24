import { Suspense } from "react";
import { BookingCalendar } from "@/features/booking/components/booking-calendar";
import { getBookableRooms } from "@/features/booking/room-availability";
import { FlashSaleSection } from "@/features/search/components/flash-sale-section";
import { GuestHistorySection } from "@/features/search/components/guest-history-section";
import {
  SportCategoryTabs,
  SportCategoryTabsSkeleton,
} from "@/features/search/components/sport-category-tabs";
import { getGuestHistory } from "@/features/search/guest-history";
import { getListings } from "@/features/search/listings";
import { DEFAULT_CRITERIA } from "@/features/search/search-params";
import { PageSchema } from "@/components/seo/page-schema";
import { routes } from "@/constants/routes";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/services/wordpress/seo-pages";
import { HomeBanners } from "./home-banners";
import { HomeListings } from "./home-listings";

/** SEO trang chủ: WordPress → "SEO trang" có đường dẫn "/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.home, {
    title: siteConfig.name,
    description: siteConfig.description,
    absoluteTitle: true,
  });
}

export default function HomePage() {
  const { rooms, isSample } = getBookableRooms();

  return (
    <>
      {/* Organization/WebSite toàn site nằm ở SiteSchema (layout) */}
      <PageSchema path={routes.home} />

      <GuestHistorySection
        history={getGuestHistory()}
        className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12"
      />

      <section className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" aria-labelledby="room-types">
        <h1 id="room-types" className="text-xl font-semibold sm:text-2xl">
          Bạn muốn chơi môn nào?
        </h1>
        <Suspense fallback={<SportCategoryTabsSkeleton className="mt-4 sm:mt-6" />}>
          <SportCategoryTabs className="mt-4 sm:mt-6" />
        </Suspense>
      </section>

      <section className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12" aria-labelledby="home-deals">
        <h2 id="home-deals" className="text-xl font-semibold sm:text-2xl">
          Ưu đãi dành cho bạn
        </h2>
        <HomeBanners className="mt-4 sm:mt-6" />
      </section>

      <FlashSaleSection
        {...getListings(DEFAULT_CRITERIA)}
        className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12"
      />

      <BookingCalendar
        rooms={rooms}
        note={
          isSample ? "Dữ liệu mẫu (chỉ khi chạy dev): phòng và lịch trống là hư cấu." : undefined
        }
        className="mx-auto max-w-[1440px] px-4 pt-8 sm:pt-12"
      />

      <HomeListings className="mx-auto flex max-w-[1440px] flex-col gap-10 px-4 py-8 sm:gap-12 sm:py-12" />
    </>
  );
}
