import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { backendFetch } from "./client";

/** Các trang có bố cục kéo thả và các khối theo thứ tự hiển thị mặc định (khớp `LAYOUT_PAGES` ở backend) */
export const DEFAULT_LAYOUTS = {
  home: [
    "deals",
    "sports",
    "booking_board",
    "venue_grid",
    "vouchers",
    "areas",
    "how_to_book",
    "faq",
  ],
  court_detail: [
    "gallery",
    "booking",
    "description",
    "contact_info",
    "price_table",
    "units",
    "amenities",
    "services",
    "ratings",
    "cancellation",
  ],
  partner_signup: ["hero", "features", "steps", "plans", "signup_form"],
  how_to_book: ["steps", "faq", "cta"],
  about: ["points", "owners", "actions"],
  contact: ["channels", "form"],
  areas: ["provinces", "wards"],
  map: ["list", "branch_chips", "near_me", "satellite", "overview"],
} as const;

export type LayoutPage = keyof typeof DEFAULT_LAYOUTS;
export type SectionKey<P extends LayoutPage> = (typeof DEFAULT_LAYOUTS)[P][number];

/**
 * Khối đang bật của một trang theo thứ tự admin đã kéo thả (API công khai `GET /public/site-layouts/:page`). Backend lỗi
 * hoặc không có lúc build thì dùng thứ tự mặc định ngay trong hàm cache (cùng lý do với `getSiteConfig`: ném lỗi hay
 * rút ngắn cache làm hỏng prerender). Admin lưu bố cục thì `updateTag("site-layout")` làm mới ngay.
 */
export async function getPageSections<P extends LayoutPage>(page: P): Promise<SectionKey<P>[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-layout");
  const defaults = DEFAULT_LAYOUTS[page] as readonly string[];
  try {
    const { sections } = await backendFetch<{ sections: string[] }>(
      `/public/site-layouts/${page}`,
      {
        method: "GET",
      },
    );
    const ordered = sections.filter((key) => defaults.includes(key));
    return (ordered.length > 0 ? ordered : [...defaults]) as SectionKey<P>[];
  } catch {
    return [...defaults] as SectionKey<P>[];
  }
}
