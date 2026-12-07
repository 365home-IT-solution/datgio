import "server-only";
import type { PublicCourt } from "@/services/backend/catalog";
import { getSportCategories, getSportCategory } from "@/services/backend/catalog";

export type CourtWithCategory = PublicCourt & { categorySlug: string; categoryName: string };

/**
 * Sân của mọi môn đang hiển thị, mỗi sân một lần (sân thuộc nhiều môn lấy môn đầu tiên). Backend lỗi thì trả rỗng.
 * Dùng cho lưới sân ở trang chủ và trang bản đồ.
 */
export async function getAllCourts(): Promise<{
  categories: { slug: string; name: string }[];
  courts: CourtWithCategory[];
}> {
  const categories = await getSportCategories();
  const pages = await Promise.all(
    categories.map((category) => getSportCategory(category.slug).catch(() => null)),
  );
  const seen = new Set<number>();
  const courts: CourtWithCategory[] = [];
  for (const [index, page] of pages.entries()) {
    for (const court of page?.courts ?? []) {
      if (seen.has(court.id)) continue;
      seen.add(court.id);
      courts.push({
        ...court,
        categorySlug: categories[index]?.slug ?? "",
        categoryName: categories[index]?.name ?? "",
      });
    }
  }
  return {
    categories: categories
      .filter((category) => courts.some((court) => court.categorySlug === category.slug))
      .map(({ slug, name }) => ({ slug, name })),
    courts,
  };
}
