import "server-only";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { wpTags } from "./api";
import { wpFetch } from "./client";
import { getSeoForContent, toMetadata, type Fallback } from "./seo";
import type { SeoData, WpContent } from "@/types/wordpress";

/**
 * SEO của trang nghiệp vụ Next.js, quản lý trong WordPress ("SEO trang", post type `seo_page`).
 * WordPress chỉ giữ SEO; nội dung trang do Next.js dựng.
 */

export type SeoPageRef = {
  id: number;
  path: string;
  title: string;
  modified_gmt: string;
  noindex: boolean;
};

/** "/san-pham" → "/san-pham/" (khớp `trailingSlash: true` và dữ liệu WordPress). */
export function normalizePath(path: string): string {
  const clean = `/${path.split(/[?#]/)[0].replace(/^\/+/, "")}`;
  return /\.[a-z0-9]{2,5}$/i.test(clean) || clean.endsWith("/") ? clean : `${clean}/`;
}

/** Mọi SEO trang đã xuất bản (dùng cho tra cứu và sitemap). */
export async function getSeoPages(): Promise<SeoPageRef[]> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.seoPages);

  const res = await wpFetch<SeoPageRef[]>("/nextjs/v1/seo-pages");
  return res?.data ?? [];
}

/** SEO đã chuẩn hoá cho một đường dẫn Next.js, `null` nếu WordPress chưa khai báo. */
export async function getSeoPageSeo(path: string): Promise<SeoData | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.seoPages);

  const normalized = normalizePath(path);
  const ref = (await getSeoPages()).find((page) => page.path === normalized);
  if (!ref) return null;

  const res = await wpFetch<Pick<WpContent, "link" | "yoast_head_json">>(
    `/wp/v2/seo-pages/${ref.id}`,
    { searchParams: { _fields: "id,link,yoast_head_json" } },
  );
  return res ? getSeoForContent(res.data, normalized) : null;
}

/**
 * Metadata cho trang nghiệp vụ: ưu tiên SEO khai báo trong WordPress, thiếu thì dùng `fallback`
 * do dev viết trong code.
 *
 * @example
 * export function generateMetadata() {
 *   return pageMetadata("/san-pham/", { title: "Sản phẩm", description: "..." });
 * }
 */
export async function pageMetadata(path: string, fallback: Omit<Fallback, "path">) {
  const normalized = normalizePath(path);
  return toMetadata(await getSeoPageSeo(normalized), {
    ...fallback,
    path: normalized,
  }) satisfies Metadata;
}
