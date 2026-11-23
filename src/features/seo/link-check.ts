import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { env } from "@/config/env";
import { routes } from "@/constants/routes";
import { siteConfig } from "@/config/site";
import { sitePages } from "@/constants/site-pages";
import { getAllArchivePaths, getAllPostPaths, wpTags } from "@/services/wordpress/api";
import { rewriteWpUrls, wpFetch } from "@/services/wordpress/client";
import { decodeEntities, stripHtml } from "@/services/wordpress/html";
import { resolveRedirect } from "@/services/wordpress/redirects";
import { getSeoSettings } from "@/services/wordpress/settings";

/**
 * Kiểm tra link nội bộ trong nội dung bài: link có dẫn tới trang thật trên website Next.js không.
 * Link trỏ domain WordPress được đổi sang domain website khi hiển thị (rewriteWpUrls), nên chỉ
 * cần đối chiếu đường dẫn.
 */

type LinkIndex = { paths: string[]; redirects: [string, string][] };

/** Mọi đường dẫn có thật + chuyển hướng đã khai báo. */
export async function getLinkIndex(): Promise<LinkIndex> {
  "use cache";
  cacheLife("minutes");
  cacheTag(wpTags.all, wpTags.posts, wpTags.archives, wpTags.redirects);

  const settings = await getSeoSettings();
  const [posts, categories, tags, authors, redirects] = await Promise.all([
    getAllPostPaths(),
    getAllArchivePaths("category"),
    getAllArchivePaths("tag"),
    settings.archives.author.disabled ? [] : getAllArchivePaths("author"),
    wpFetch<{ source: string; destination: string | null }[]>("/nextjs/v1/redirects"),
  ]);

  const paths = [
    routes.home,
    routes.blog,
    "/feed.xml",
    "/sitemap.xml",
    ...sitePages.map((page) => page.path),
    ...posts.map((post) => routes.post(post.slug)),
    ...categories.map((item) => routes.archive("category", item.slug)),
    ...tags.map((item) => routes.archive("tag", item.slug)),
    ...authors.map((item) => routes.archive("author", item.slug)),
  ];

  return {
    paths,
    redirects: (redirects?.data ?? []).map((r) => [
      r.source.toLowerCase(),
      toSitePath(rewriteWpUrls(r.destination ?? "")) ?? r.destination ?? "",
    ]),
  };
}

/** URL tuyệt đối trên domain website → đường dẫn; URL ngoài → null. */
function toSitePath(url: string): string | null {
  if (url.startsWith("/")) return url;
  return url.startsWith(siteConfig.url) ? url.slice(siteConfig.url.length) || "/" : null;
}

const safeDecode = (value: string) => {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
};

const withSlash = (path: string) =>
  /\.[a-z0-9]{2,5}$/i.test(path) || path.endsWith("/") ? path : `${path}/`;

/** /blog/page/3/ hoặc /blog/category/x/page/2/ → đường dẫn gốc để đối chiếu. */
const stripPaging = (path: string) => path.replace(/page\/\d+\/$/, "");

export type LinkIssue = {
  href: string;
  text: string;
  kind: "broken" | "redirect";
  detail: string;
};

export type LinkCheck = { internal: number; issues: LinkIssue[] };

/** Phân loại mọi link nội bộ trong HTML bài viết. */
export async function checkLinks(html: string, index: LinkIndex): Promise<LinkCheck> {
  const paths = new Set(index.paths);
  const redirects = new Map(index.redirects);
  const siteHost = new URL(siteConfig.url).host;
  const wpHost = env.wordpressUrl ? new URL(env.wordpressUrl).host : null;

  const issues: LinkIssue[] = [];
  let internal = 0;

  for (const [, rawHref, inner] of html.matchAll(
    /<a\b[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const href = decodeEntities(rawHref).trim();
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;

    let url: URL;
    try {
      url = new URL(href, siteConfig.url);
    } catch {
      continue;
    }
    if (url.host !== siteHost && url.host !== wpHost) continue; // link ra ngoài
    internal++;

    const text = stripHtml(inner).slice(0, 80) || "(không có chữ)";
    const path = withSlash(safeDecode(url.pathname));
    const report = (kind: LinkIssue["kind"], detail: string) =>
      issues.push({ href, text, kind, detail });

    // Link chỉ có nghĩa trong WordPress
    if (
      url.searchParams.has("p") ||
      url.searchParams.has("page_id") ||
      url.searchParams.has("attachment_id")
    ) {
      report("broken", "Link rút gọn của WordPress (?p=) — thay bằng link bài trên website.");
      continue;
    }
    if (/^\/(wp-admin|wp-login\.php)/.test(path)) {
      report("broken", "Link tới trang quản trị WordPress.");
      continue;
    }
    // File (ảnh, PDF...) — không kiểm tra
    if (/\.[a-z0-9]{2,5}\/?$/i.test(path) && !path.endsWith(".xml")) continue;

    if (paths.has(path) || paths.has(stripPaging(path))) continue;

    const target =
      redirects.get(path.toLowerCase()) ??
      (await resolveRedirect(path).catch(() => null))?.destination;
    if (target) {
      report(
        "redirect",
        `Đang chuyển hướng tới ${target} — sửa link thành đích để tránh bước chuyển hướng.`,
      );
      continue;
    }

    report(
      "broken",
      path.includes("/attachment/")
        ? "Trang đính kèm của WordPress không có trên website — link thẳng tới file hoặc bỏ link."
        : `${path} không tồn tại trên website (404).`,
    );
  }

  return { internal, issues };
}
