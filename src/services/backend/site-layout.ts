import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { backendFetch } from "./client";

/** Các khối trang chủ, theo thứ tự hiển thị mặc định (trước khi admin cấu hình) */
export const DEFAULT_HOME_SECTIONS = [
  "deals",
  "sports",
  "booking_board",
  "venue_grid",
  "vouchers",
  "areas",
  "how_to_book",
  "faq",
] as const;

export type HomeSectionKey = (typeof DEFAULT_HOME_SECTIONS)[number];

/**
 * Khối đang bật của trang chủ theo thứ tự admin đã kéo thả (API công khai `GET /public/site-layouts/home`). Backend lỗi
 * hoặc không có lúc build thì dùng thứ tự mặc định ngay trong hàm cache (cùng lý do với `getSiteConfig`: ném lỗi hay
 * rút ngắn cache làm hỏng prerender). Admin lưu bố cục thì `updateTag("home-layout")` làm mới ngay.
 */
export async function getHomeSections(): Promise<HomeSectionKey[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("home-layout");
  try {
    const { sections } = await backendFetch<{ sections: string[] }>("/public/site-layouts/home", {
      method: "GET",
    });
    const known = new Set<string>(DEFAULT_HOME_SECTIONS);
    const ordered = sections.filter((key): key is HomeSectionKey => known.has(key));
    return ordered.length > 0 ? ordered : [...DEFAULT_HOME_SECTIONS];
  } catch {
    return [...DEFAULT_HOME_SECTIONS];
  }
}
