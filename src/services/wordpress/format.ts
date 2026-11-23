import "server-only";
import { absoluteUrl, siteConfig } from "@/config/site";
import { rewriteWpUrls } from "./client";
import { decodeEntities, stripHtml, truncate } from "./html";
import type { WpContent, WpPostSummary } from "@/types/wordpress";

export type FeaturedImage = { src: string; alt: string; width: number; height: number };

export function postTitle(content: WpPostSummary): string {
  return decodeEntities(content.title.rendered);
}

export function postExcerpt(content: WpPostSummary, max = 180): string {
  return truncate(stripHtml(content.excerpt.rendered), max);
}

/** HTML nội dung bài, đã đổi link nội bộ WordPress sang domain frontend. */
export function postHtml(content: WpContent): string {
  return rewriteWpUrls(content.content.rendered);
}

/**
 * Ảnh đại diện. Thứ tự nguồn: `nextjs_seo.image` (mu-plugin, có trong danh sách nhẹ) →
 * `_embedded` (trang chi tiết) → og:image của Yoast (khi chưa cài mu-plugin).
 */
export function featuredImage(content: WpPostSummary): FeaturedImage | null {
  const seoImage = content.nextjs_seo?.image;
  if (seoImage?.url) {
    return {
      src: seoImage.url,
      alt: seoImage.alt || postTitle(content),
      width: seoImage.width || 1200,
      height: seoImage.height || 630,
    };
  }
  const media = content._embedded?.["wp:featuredmedia"]?.[0];
  if (media?.source_url) {
    return {
      src: media.source_url,
      alt: media.alt_text || postTitle(content),
      width: media.media_details?.width ?? 1200,
      height: media.media_details?.height ?? 630,
    };
  }
  const og = content.yoast_head_json?.og_image?.[0];
  return og?.url
    ? { src: og.url, alt: postTitle(content), width: og.width ?? 1200, height: og.height ?? 630 }
    : null;
}

export function postCategories(content: WpPostSummary) {
  return (content._embedded?.["wp:term"] ?? [])
    .flat()
    .filter((term) => term.taxonomy === "category");
}

export function postTags(content: WpPostSummary) {
  return (content._embedded?.["wp:term"] ?? [])
    .flat()
    .filter((term) => term.taxonomy === "post_tag");
}

/** Chuyên mục chính: do Yoast / Rank Math chọn (mu-plugin), nếu không có thì chuyên mục đầu. */
export function primaryCategory(content: WpPostSummary): { name: string; slug: string } | null {
  const primary = content.nextjs_seo?.primary_category;
  if (primary) return { name: decodeEntities(primary.name), slug: primary.slug };
  const first = postCategories(content)[0];
  return first ? { name: decodeEntities(first.name), slug: first.slug } : null;
}

export function postAuthor(content: WpPostSummary): string | undefined {
  return content._embedded?.author?.[0]?.name;
}

export function postAuthorInfo(content: WpPostSummary) {
  const author = content._embedded?.author?.[0];
  if (!author?.name) return null;
  return {
    name: author.name,
    slug: author.slug,
    description: author.description ?? "",
    avatar: author.avatar_urls?.["96"] ?? author.avatar_urls?.["48"] ?? null,
  };
}

/**
 * Thời điểm UTC chuẩn ISO. WordPress trả `date` theo giờ site KHÔNG kèm múi giờ,
 * nên luôn dùng `*_gmt` + "Z" (nếu thiếu thì coi `date` là giờ Việt Nam).
 */
export function wpDateToIso(gmt: string | undefined, local: string): string {
  // REST trả "2026-11-05T07:45:28", MySQL trả "2026-11-05 07:45:28" — chuẩn hoá cả hai
  if (gmt) return new Date(`${gmt.replace(" ", "T").replace(/Z$/, "")}Z`).toISOString();
  return new Date(`${local}+07:00`).toISOString();
}

export const publishedAt = (c: WpPostSummary) => wpDateToIso(c.date_gmt, c.date);
export const modifiedAt = (c: WpPostSummary) => wpDateToIso(c.modified_gmt, c.modified);

/** Hiển thị ngày theo múi giờ của site (Settings → General của WordPress). */
export function formatDate(iso: string, timeZone = "Asia/Ho_Chi_Minh") {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "long", timeZone }).format(new Date(iso));
}

/** JSON-LD dự phòng khi WordPress chưa có plugin SEO. */
export function articleSchema(content: WpContent, path: string) {
  const image = featuredImage(content);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: postTitle(content),
    description: postExcerpt(content, 300),
    datePublished: publishedAt(content),
    dateModified: modifiedAt(content),
    mainEntityOfPage: absoluteUrl(path),
    image: image ? [image.src] : undefined,
    author: postAuthor(content) ? { "@type": "Person", name: postAuthor(content) } : undefined,
    publisher: { "@type": "Organization", name: siteConfig.name, url: siteConfig.url },
  };
}
