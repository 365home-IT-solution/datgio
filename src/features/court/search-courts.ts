import "server-only";
import { getAllCourts, type CourtWithCategory } from "@/features/court/all-courts";
import { foldText } from "@/lib/text";

/** Kết quả tìm sân: chỉ các trường trang cần để vẽ gợi ý và thẻ sân */
export type CourtHit = Pick<
  CourtWithCategory,
  | "id"
  | "name"
  | "slug"
  | "address"
  | "wardName"
  | "provinceName"
  | "priceFrom"
  | "coverUrl"
  | "unitCount"
  | "shortDescription"
  | "categoryName"
>;

/**
 * Tìm sân theo tên, địa chỉ, phường, tỉnh và môn, không phân biệt dấu và hoa thường. Mọi từ trong câu tìm đều phải
 * có mặt; sân khớp ở tên xếp trước (khớp đầu tên cao nhất).
 */
export async function searchCourts(query: string, limit = 20): Promise<CourtHit[]> {
  const tokens = foldText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const { courts } = await getAllCourts();
  const scored: { court: CourtWithCategory; score: number }[] = [];
  for (const court of courts) {
    const name = foldText(court.name);
    const place = foldText(
      [
        court.address,
        court.wardName,
        court.provinceName,
        court.categoryName,
        court.shortDescription,
      ]
        .filter(Boolean)
        .join(" "),
    );
    const haystack = `${name} ${place}`;
    if (!tokens.every((token) => haystack.includes(token))) continue;
    const score = tokens.reduce(
      (sum, token) => sum + (name.startsWith(token) ? 3 : name.includes(token) ? 2 : 1),
      0,
    );
    scored.push({ court, score });
  }
  scored.sort((a, b) => b.score - a.score || a.court.name.localeCompare(b.court.name, "vi"));
  return scored.slice(0, limit).map(({ court }) => ({
    id: court.id,
    name: court.name,
    slug: court.slug,
    address: court.address,
    wardName: court.wardName,
    provinceName: court.provinceName,
    priceFrom: court.priceFrom,
    coverUrl: court.coverUrl,
    unitCount: court.unitCount,
    shortDescription: court.shortDescription,
    categoryName: court.categoryName,
  }));
}
