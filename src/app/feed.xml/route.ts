import { routes } from "@/constants/routes";
import { absoluteUrl, siteConfig } from "@/config/site";
import { getAuthorNames, getPosts } from "@/services/wordpress/api";
import { rewriteWpUrls } from "@/services/wordpress/client";
import {
  featuredImage,
  postExcerpt,
  postTitle,
  primaryCategory,
  publishedAt,
} from "@/services/wordpress/format";
import { getSeoSettings } from "@/services/wordpress/settings";

const escapeXml = (value: string) =>
  value.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );

/**
 * RSS 2.0 cho blog: 20 bài mới nhất (bỏ bài noindex).
 * Giúp Google Discover, trình đọc tin, và các nền tảng tổng hợp phát hiện bài mới nhanh.
 */
export async function GET() {
  const [settings, { items }, authors] = await Promise.all([
    getSeoSettings(),
    getPosts({ perPage: 25 }),
    getAuthorNames(),
  ]);
  const posts = items.filter((post) => !post.nextjs_seo?.noindex).slice(0, 20);
  const feedUrl = absoluteUrl("/feed.xml");
  const lastBuild = posts[0] ? publishedAt(posts[0]) : new Date(0).toISOString();

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>${escapeXml(`${siteConfig.name} — Blog`)}</title>
<link>${absoluteUrl(routes.blog)}</link>
<description>${escapeXml(siteConfig.description)}</description>
<language>${escapeXml(settings.locale.replace("_", "-"))}</language>
<lastBuildDate>${new Date(lastBuild).toUTCString()}</lastBuildDate>
<atom:link href="${feedUrl}" rel="self" type="application/rss+xml"/>
${posts
  .map((post) => {
    const url = absoluteUrl(routes.post(post.slug));
    const image = featuredImage(post);
    const category = primaryCategory(post);
    const author = post.author ? authors[post.author]?.name : undefined;
    return `<item>
<title>${escapeXml(postTitle(post))}</title>
<link>${url}</link>
<guid isPermaLink="true">${url}</guid>
<pubDate>${new Date(publishedAt(post)).toUTCString()}</pubDate>
<description>${escapeXml(postExcerpt(post, 300))}</description>${category ? `\n<category>${escapeXml(category.name)}</category>` : ""}${author ? `\n<dc:creator>${escapeXml(author)}</dc:creator>` : ""}${image ? `\n<media:content url="${escapeXml(rewriteWpUrls(image.src))}" medium="image" width="${image.width}" height="${image.height}"/>` : ""}
</item>`;
  })
  .join("\n")}
</channel>
</rss>`;

  return new Response(body, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
