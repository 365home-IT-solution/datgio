import "server-only";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { env } from "@/config/env";
import { absoluteUrl, rssAlternate, siteConfig } from "@/config/site";
import { wpTags } from "./api";
import { rewriteWpUrls, wpFetch } from "./client";
import { decodeEntities, stripHtml, truncate } from "./html";
import type { SeoData, WpContent, YoastHeadJson } from "@/types/wordpress";

/* ------------------------------------------------------------------ */
/* Chuẩn hoá dữ liệu từ plugin SEO                                     */
/* ------------------------------------------------------------------ */

function parseRobotsDirectives(directives: string[]): SeoData["robots"] {
  const list = directives.map((d) => d.trim().toLowerCase()).filter(Boolean);
  const value = (key: string) => list.find((d) => d.startsWith(`${key}:`))?.split(":")[1];
  const num = (v?: string) => (v === undefined ? undefined : Number(v));
  return {
    index: !list.includes("noindex"),
    follow: !list.includes("nofollow"),
    maxSnippet: num(value("max-snippet")),
    maxImagePreview: value("max-image-preview") as "none" | "standard" | "large" | undefined,
    maxVideoPreview: num(value("max-video-preview")),
  };
}

/** Giải mã HTML entity trong mọi chuỗi của một object (schema Yoast chứa "&#8226;"...). */
function decodeDeep(value: unknown): unknown {
  if (typeof value === "string") return decodeEntities(value);
  if (Array.isArray(value)) return value.map(decodeDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeDeep(v)]));
  }
  return value;
}

/** Yoast SEO → SeoData (từ `yoast_head_json` hoặc endpoint `yoast/v1/get_head`). */
export function fromYoast(yoast: YoastHeadJson): SeoData {
  const r = yoast.robots ?? {};
  // Yoast trả chuỗi đã encode HTML entity (vd "&#8226;") → giải mã cho metadata
  const text = (value?: string) => (value ? decodeEntities(value) : undefined);
  return {
    title: text(yoast.title),
    description: text(yoast.description),
    canonical: yoast.canonical,
    robots: parseRobotsDirectives(
      [r.index, r.follow, r["max-snippet"], r["max-image-preview"], r["max-video-preview"]].filter(
        (d): d is string => Boolean(d),
      ),
    ),
    openGraph: {
      type: yoast.og_type,
      title: text(yoast.og_title),
      description: text(yoast.og_description),
      url: yoast.og_url,
      siteName: text(yoast.og_site_name),
      locale: yoast.og_locale,
      images: yoast.og_image,
      publishedTime: yoast.article_published_time,
      modifiedTime: yoast.article_modified_time,
    },
    twitter: {
      card: yoast.twitter_card,
      title: text(yoast.twitter_title),
      description: text(yoast.twitter_description),
      image: yoast.twitter_image,
    },
    schema: decodeDeep(yoast.schema),
  };
}

function tagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const [, key, doubleQuoted, singleQuoted] of tag.matchAll(
    /([a-zA-Z:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
  )) {
    attrs[key.toLowerCase()] = decodeEntities(doubleQuoted ?? singleQuoted ?? "");
  }
  return attrs;
}

/** Rank Math (Headless CMS Support) → SeoData. Đầu vào là chuỗi HTML <head>. */
export function fromRankMathHead(head: string): SeoData {
  const meta = new Map<string, string>();
  const images: { url: string; width?: number; height?: number; type?: string }[] = [];

  for (const [tag] of head.matchAll(/<meta\s[^>]*>/gi)) {
    const a = tagAttributes(tag);
    const key = a.property ?? a.name;
    if (!key || a.content === undefined) continue;
    if (key === "og:image") images.push({ url: a.content });
    else if (key === "og:image:width" && images.at(-1)) images.at(-1)!.width = Number(a.content);
    else if (key === "og:image:height" && images.at(-1)) images.at(-1)!.height = Number(a.content);
    else if (key === "og:image:type" && images.at(-1)) images.at(-1)!.type = a.content;
    else if (!meta.has(key)) meta.set(key, a.content);
  }

  const canonicalTag = head.match(/<link\s[^>]*rel=["']canonical["'][^>]*>/i)?.[0];
  const title = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const schemas = [
    ...head.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ].flatMap(([, json]) => {
    try {
      return [JSON.parse(json)];
    } catch {
      return [];
    }
  });

  return {
    title: title ? decodeEntities(title.trim()) : undefined,
    description: meta.get("description"),
    canonical: canonicalTag ? tagAttributes(canonicalTag).href : undefined,
    robots: meta.has("robots") ? parseRobotsDirectives(meta.get("robots")!.split(",")) : undefined,
    openGraph: {
      type: meta.get("og:type"),
      title: meta.get("og:title"),
      description: meta.get("og:description"),
      url: meta.get("og:url"),
      siteName: meta.get("og:site_name"),
      locale: meta.get("og:locale"),
      images,
      publishedTime: meta.get("article:published_time"),
      modifiedTime: meta.get("article:modified_time"),
    },
    twitter: {
      card: meta.get("twitter:card"),
      title: meta.get("twitter:title"),
      description: meta.get("twitter:description"),
      image: meta.get("twitter:image"),
    },
    schema: schemas.length === 0 ? undefined : schemas.length === 1 ? schemas[0] : schemas,
  };
}

/** Đổi mọi URL WordPress trong SeoData sang domain Next.js. */
function rewriteSeo(seo: SeoData): SeoData {
  return JSON.parse(rewriteWpUrls(JSON.stringify(seo))) as SeoData;
}

/* ------------------------------------------------------------------ */
/* Lấy SEO                                                             */
/* ------------------------------------------------------------------ */

/**
 * SEO cho một URL WordPress bất kỳ (trang chủ, archive...). Dùng endpoint head của plugin:
 * - Yoast:     /wp-json/yoast/v1/get_head?url=
 * - Rank Math: /wp-json/rankmath/v1/getHead?url=  (bật "Headless CMS Support")
 */
export async function getSeoForWpUrl(wpUrl: string): Promise<SeoData | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.seo);

  if (env.seoProvider === "rankmath") {
    const res = await wpFetch<{ success: boolean; head: string }>("/rankmath/v1/getHead", {
      searchParams: { url: wpUrl },
    });
    return res?.data.success ? rewriteSeo(fromRankMathHead(res.data.head)) : null;
  }

  const res = await wpFetch<{ json?: YoastHeadJson }>("/yoast/v1/get_head", {
    searchParams: { url: wpUrl },
  });
  return res?.data.json ? rewriteSeo(fromYoast(res.data.json)) : null;
}

/**
 * SEO cho bài viết / trang. Yoast nhúng sẵn `yoast_head_json` nên không tốn thêm request.
 * @param path Đường dẫn thật trên Next.js (vd `/blog/slug/`). Nếu permalink WordPress khác
 *   (vd `/slug/`), mọi URL trỏ tới chính trang này (canonical, og:url, schema @id) được đổi
 *   sang `path`. Canonical tuỳ chỉnh trỏ đi nơi khác vẫn được giữ nguyên.
 */
export async function getSeoForContent(
  content: Pick<WpContent, "link" | "yoast_head_json">,
  path: string,
): Promise<SeoData | null> {
  const seo =
    env.seoProvider === "yoast" && content.yoast_head_json
      ? rewriteSeo(fromYoast(content.yoast_head_json))
      : await getSeoForWpUrl(content.link);
  if (!seo) return null;

  const wpUrl = rewriteWpUrls(content.link);
  const nextUrl = absoluteUrl(path);
  if (wpUrl === nextUrl) return seo;
  return JSON.parse(JSON.stringify(seo).replaceAll(wpUrl, nextUrl)) as SeoData;
}

/* ------------------------------------------------------------------ */
/* SeoData → Next.js Metadata                                          */
/* ------------------------------------------------------------------ */

/** Ảnh hiện khi chia sẻ link của trang chưa có ảnh riêng (public/og-default.png, 1200×630) */
const DEFAULT_SHARE_IMAGE = "/og-default.png";

export type Fallback = {
  title: string;
  description?: string;
  /** Đường dẫn trên Next.js, dùng làm canonical nếu plugin không trả về. */
  path: string;
  image?: string;
  type?: "website" | "article";
  /** Không ghép template "%s | 365home" (dùng cho trang chủ). */
  absoluteTitle?: boolean;
};

export function toMetadata(seo: SeoData | null, fallback: Fallback): Metadata {
  const og = seo?.openGraph;
  const robots = seo?.robots;
  const description = seo?.description ?? fallback.description;
  const images = og?.images?.length ? og.images : [{ url: fallback.image ?? DEFAULT_SHARE_IMAGE }];
  const ogType = (og?.type ?? fallback.type) === "article" ? "article" : "website";

  return {
    // Title từ plugin đã gồm tên site (vd "Bài viết - 365home") → dùng absolute
    title: seo?.title
      ? { absolute: seo.title }
      : fallback.absoluteTitle
        ? { absolute: fallback.title }
        : fallback.title,
    description,
    alternates: { canonical: seo?.canonical ?? fallback.path, types: rssAlternate },
    robots: robots && {
      index: robots.index,
      follow: robots.follow,
      googleBot: {
        index: robots.index,
        follow: robots.follow,
        "max-snippet": robots.maxSnippet,
        "max-image-preview": robots.maxImagePreview,
        "max-video-preview": robots.maxVideoPreview,
      },
    },
    openGraph: {
      type: ogType,
      title: og?.title ?? seo?.title ?? fallback.title,
      description: og?.description ?? description,
      url: og?.url ?? fallback.path,
      siteName: og?.siteName ?? siteConfig.name,
      locale: og?.locale ?? siteConfig.locale,
      images,
      ...(ogType === "article" && {
        publishedTime: og?.publishedTime,
        modifiedTime: og?.modifiedTime,
      }),
    },
    twitter: {
      card: (seo?.twitter?.card as "summary_large_image" | "summary") ?? "summary_large_image",
      title: seo?.twitter?.title,
      description: seo?.twitter?.description,
      images: seo?.twitter?.image ? [seo.twitter.image] : undefined,
    },
  };
}

/** Metadata dự phòng từ chính nội dung WP (khi chưa cài plugin SEO). */
export function contentFallback(content: WpContent, path: string): Fallback {
  return {
    title: decodeEntities(content.title.rendered),
    description: truncate(stripHtml(content.excerpt.rendered)),
    path,
    image: content._embedded?.["wp:featuredmedia"]?.[0]?.source_url,
    type: content.type === "post" ? "article" : "website",
  };
}
