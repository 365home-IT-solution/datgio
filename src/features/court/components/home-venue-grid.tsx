import { connection } from "next/server";
import { VenueGridFilter, type VenueItem } from "@/features/court/components/venue-grid-filter";
import { getSportCategories, getSportCategory } from "@/services/backend/catalog";

/** Tối đa số sân hiện ở trang chủ; xem hết ở trang danh mục môn */
const LIMIT = 48;

/**
 * Lưới sân nổi bật của trang chủ (như venue-grid của 365sport): gom sân của mọi môn đang hiển thị, mỗi sân một thẻ.
 * Lấy lúc có request nên build không cần backend; backend lỗi thì không hiện khối này.
 */
export async function HomeVenueGrid({ className }: { className?: string }) {
  await connection();
  const categories = await getSportCategories();
  const pages = await Promise.all(
    categories.map((category) => getSportCategory(category.slug).catch(() => null)),
  );
  const seen = new Set<number>();
  const courts: VenueItem[] = [];
  for (const page of pages) {
    for (const court of page?.courts ?? []) {
      if (seen.has(court.id)) continue;
      seen.add(court.id);
      courts.push({ ...court, categorySlug: page?.slug ?? "" });
    }
  }
  if (courts.length === 0) return null;

  return (
    <section aria-labelledby="home-venues" className={className}>
      <h2 id="home-venues" className="mb-4 text-xl font-semibold sm:mb-5 sm:text-2xl">
        Sân nổi bật
      </h2>
      <VenueGridFilter
        courts={courts.slice(0, LIMIT)}
        categories={categories
          .filter((category) => courts.some((court) => court.categorySlug === category.slug))
          .map(({ slug, name }) => ({ slug, name }))}
      />
    </section>
  );
}
