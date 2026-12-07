import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { routes } from "@/constants/routes";
import { absoluteUrl } from "@/config/site";
import { sitePages } from "@/constants/site-pages";
import { getAllArchivePaths, getAllPostPaths } from "@/services/wordpress/api";
import { rewriteWpUrls } from "@/services/wordpress/client";
import { wpDateToIso } from "@/services/wordpress/format";
import { getAllCourtSlugs, getAreas, getSportCategories } from "@/services/backend/catalog";
import { getSeoPages } from "@/services/wordpress/seo-pages";
import { getSeoSettings } from "@/services/wordpress/settings";

/**
 * Sitemap theo thiết lập SEO của WordPress:
 * - Trang nghiệp vụ Next.js (site-pages.ts) + "SEO trang", trừ trang đặt noindex
 * - Bài viết không noindex, kèm ảnh đại diện (image sitemap)
 * - Chuyên mục / thẻ / tác giả có bài và không bị noindex
 * - WordPress "Ngăn công cụ tìm kiếm" → sitemap rỗng
 * Admin, API, preview không bao giờ nằm trong sitemap.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Dựng lúc có request: lúc build (CI) không có backend nên bản dựng sẵn sẽ thiếu môn, khu vực và sân
  await connection();
  // WordPress lỗi thì sitemap vẫn phải có trang, môn, khu vực, sân: chỉ thiếu phần của WordPress
  const optional = <T>(read: Promise<T>, fallback: T) => read.catch(() => fallback);
  const settings = await optional(getSeoSettings(), null);
  if (settings && !settings.blog_public) return [];

  const [seoPages, posts, categories, tags, authors, sportCategories, areas, courtSlugs] =
    await Promise.all([
      optional(getSeoPages(), []),
      optional(getAllPostPaths(), []),
      !settings || settings.archives.category.noindex
        ? []
        : optional(getAllArchivePaths("category"), []),
      !settings || settings.archives.post_tag.noindex
        ? []
        : optional(getAllArchivePaths("tag"), []),
      !settings || settings.archives.author.noindex || settings.archives.author.disabled
        ? []
        : optional(getAllArchivePaths("author"), []),
      getSportCategories(),
      getAreas(),
      getAllCourtSlugs(),
    ]);

  // Trang nghiệp vụ: danh sách trong code là nguồn sự thật (trang chắc chắn tồn tại);
  // "SEO trang" trong WordPress chỉ quyết định noindex và ngày cập nhật SEO.
  const seoByPath = new Map(seoPages.map((page) => [page.path, page]));
  const pages = sitePages
    .filter((page) => !seoByPath.get(page.path)?.noindex)
    .map((page) => {
      const seo = seoByPath.get(page.path);
      return {
        url: absoluteUrl(page.path),
        ...(seo && { lastModified: wpDateToIso(seo.modified_gmt, seo.modified_gmt) }),
        changeFrequency: page.changeFrequency ?? ("weekly" as const),
        priority: page.priority ?? 0.6,
      };
    });

  const archives = (
    [
      ["category", categories],
      ["tag", tags],
      ["author", authors],
    ] as const
  ).flatMap(([kind, items]) =>
    items
      .filter((item) => !item.noindex && item.count > 0)
      .map((item) => ({
        url: absoluteUrl(routes.archive(kind, item.slug)),
        changeFrequency: "weekly" as const,
        priority: kind === "category" ? 0.6 : 0.4,
      })),
  );

  return [
    ...pages,
    ...posts
      .filter((post) => !post.noindex)
      .map((post) => ({
        url: absoluteUrl(routes.post(post.slug)),
        lastModified: wpDateToIso(post.modified_gmt, post.modified),
        changeFrequency: "weekly" as const,
        priority: 0.7,
        ...(post.image && { images: [rewriteWpUrls(post.image)] }),
      })),
    ...archives,
    ...sportCategories.map((category) => ({
      url: absoluteUrl(routes.sportCategory(category.slug)),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...areas.map((area) => ({
      url: absoluteUrl(routes.area(area.slug)),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...courtSlugs.map((slug) => ({
      url: absoluteUrl(routes.court(slug)),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
