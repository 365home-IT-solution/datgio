import { connection } from "next/server";
import { getAllCourts } from "@/features/court/all-courts";
import { VenueGridFilter } from "@/features/court/components/venue-grid-filter";

/** Tối đa số sân hiện ở trang chủ; xem hết ở trang danh mục môn */
const LIMIT = 48;

/**
 * Lưới sân nổi bật của trang chủ (như venue-grid của 365sport): gom sân của mọi môn đang hiển thị, mỗi sân một thẻ.
 * Lấy lúc có request nên build không cần backend; backend lỗi thì không hiện khối này.
 */
export async function HomeVenueGrid({ className }: { className?: string }) {
  await connection();
  const { categories, courts } = await getAllCourts();
  if (courts.length === 0) return null;

  return (
    <section aria-labelledby="home-venues" className={className}>
      <h2 id="home-venues" className="mb-4 text-xl font-semibold sm:mb-5 sm:text-2xl">
        Sân nổi bật
      </h2>
      <VenueGridFilter courts={courts.slice(0, LIMIT)} categories={categories} />
    </section>
  );
}
