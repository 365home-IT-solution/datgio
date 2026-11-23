import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { env } from "@/config/env";
import type { LinkCheck, LinkIssue } from "@/features/seo/link-check";
import { siteConfig } from "@/config/site";
import { sitePages } from "@/constants/site-pages";
import { wpTags } from "@/services/wordpress/api";
import { wpFetch } from "@/services/wordpress/client";
import { decodeEntities } from "@/services/wordpress/html";
import { getSeoForWpUrl } from "@/services/wordpress/seo";
import type { SeoPageRef } from "@/services/wordpress/seo-pages";
import { countWords, slugify } from "@/services/wordpress/toc";
import type { PostSeoField, WpSeoSettings, YoastHeadJson } from "@/types/wordpress";

/**
 * Kiểm tra SEO cho admin: thiết lập WordPress + từng bài viết.
 * Ngưỡng theo khuyến nghị phổ biến (Google cắt title ~60 ký tự, description ~160 ký tự).
 */

export type CheckStatus = "ok" | "warn" | "error";
export type Check = { label: string; status: CheckStatus; detail?: string };

/* ------------------------------------------------------------------ */
/* Thiết lập site                                                      */
/* ------------------------------------------------------------------ */

/**
 * @param apiPublic kết quả `isRestApiPublic()`: true = ai cũng đọc được REST API của WordPress.
 */
export function auditSettings(
  settings: WpSeoSettings,
  seoPages: SeoPageRef[],
  apiPublic?: boolean | null,
): Check[] {
  const checks: Check[] = [];
  const add = (label: string, ok: boolean, detail: string, failStatus: CheckStatus = "warn") =>
    checks.push({ label, status: ok ? "ok" : failStatus, detail: ok ? undefined : detail });

  add(
    "mu-plugin Next.js Headless đã cài",
    settings.plugin_version !== null,
    "Copy wordpress/mu-plugins vào wp-content/mu-plugins/. Đang dùng thiết lập mặc định.",
    "error",
  );
  add(
    "Có plugin SEO (Yoast hoặc Rank Math)",
    settings.provider !== "none",
    "Cài Yoast SEO hoặc Rank Math để quản lý title, description, schema.",
    "error",
  );
  add(
    "Cho phép công cụ tìm kiếm index",
    settings.blog_public,
    'WordPress → Cài đặt → Đọc: đang bật "Ngăn chặn công cụ tìm kiếm" — toàn site noindex. Chỉ dùng cho staging.',
    "error",
  );
  add(
    "Đường dẫn bài viết /blog/%postname%/",
    settings.permalink_structure === "/blog/%postname%/",
    `Hiện tại: "${settings.permalink_structure || "mặc định"}". Cài đặt → Đường dẫn tĩnh → Tuỳ chỉnh: /blog/%postname%/`,
  );
  add(
    "Tiền tố chuyên mục / thẻ",
    settings.category_base === "blog/category" && settings.tag_base === "blog/tag",
    `Hiện tại: "${settings.category_base}", "${settings.tag_base}". Đặt blog/category và blog/tag để canonical khớp.`,
  );
  add(
    "Tên site WordPress khớp website",
    !settings.site_name || settings.site_name === siteConfig.name,
    `WordPress: "${settings.site_name}", website: "${siteConfig.name}". Plugin SEO ghép tên này vào title (%%sitename%%) — đổi ở Cài đặt → Tổng quan.`,
  );
  add(
    "Mã xác minh Google Search Console",
    Boolean(settings.verification.google),
    "Plugin SEO → Webmaster Tools (Yoast) / General → Webmaster Tools (Rank Math).",
  );
  add(
    "Mã xác minh Bing Webmaster",
    Boolean(settings.verification.bing),
    "Không bắt buộc, nên có để index trên Bing / Copilot.",
  );
  add(
    "Tổ chức: tên và logo (schema Organization)",
    Boolean(settings.organization?.name && settings.organization?.logo),
    "Plugin SEO → Site representation / Knowledge Graph: nhập tên tổ chức và logo.",
  );
  add(
    "Hồ sơ mạng xã hội (sameAs)",
    settings.social.length > 0,
    "Thêm Facebook, YouTube, Zalo OA... trong phần Social của plugin SEO.",
  );

  const seoPaths = new Set(seoPages.map((page) => page.path));
  const missing = sitePages.filter((page) => !seoPaths.has(page.path)).map((p) => p.path);
  add(
    'Mọi trang nghiệp vụ đã có "SEO trang"',
    missing.length === 0,
    `Chưa khai báo: ${missing.join(", ")} — đang dùng SEO mặc định trong code.`,
  );
  const knownPaths = new Set(sitePages.map((page) => page.path));
  const unknown = seoPages.filter((page) => !knownPaths.has(page.path)).map((p) => p.path);
  add(
    '"SEO trang" trỏ tới trang có thật',
    unknown.length === 0,
    `Không có trong src/constants/site-pages.ts: ${unknown.join(", ")} — kiểm tra đường dẫn hoặc báo dev thêm trang.`,
  );
  if (apiPublic !== undefined && apiPublic !== null) {
    add(
      "REST API WordPress không công khai",
      !apiPublic,
      "Ai cũng đọc được /wp-json (cào nội dung, liệt kê user, dò lỗ hổng plugin). Khai báo NEXTJS_API_KEY trong wp-config.php và WORDPRESS_API_KEY cho website.",
      "error",
    );
  }

  return checks;
}

/**
 * Gọi thử REST API của WordPress KHÔNG kèm khoá: true nếu vẫn đọc được (API công khai).
 * `null` khi không xác định được (WordPress chưa cấu hình / lỗi mạng).
 */
export async function isRestApiPublic(): Promise<boolean | null> {
  if (!env.wordpressUrl) return null;
  try {
    const res = await fetch(`${env.wordpressUrl}/wp-json/wp/v2/posts?per_page=1&_fields=id`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401 || res.status === 403) return false;
    return res.ok ? true : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Bài viết                                                            */
/* ------------------------------------------------------------------ */

export type AuditPost = {
  id: number;
  slug: string;
  title: { rendered: string };
  content: { rendered: string };
  modified_gmt: string;
  /** Title/description đã render: từ Yoast (yoast_head_json) hoặc Rank Math (getHead). */
  yoast_head_json?: Pick<YoastHeadJson, "title" | "description" | "robots">;
  nextjs_seo?: PostSeoField;
};

export async function getPostsForAudit(limit = 30): Promise<AuditPost[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(wpTags.all, wpTags.posts);

  const res = await wpFetch<(AuditPost & { link: string })[]>("/wp/v2/posts", {
    searchParams: {
      per_page: limit,
      _fields:
        "id,slug,link,title,content,modified_gmt,yoast_head_json.title,yoast_head_json.description,yoast_head_json.robots,nextjs_seo",
    },
  });
  const posts = res?.data ?? [];
  if (env.seoProvider !== "rankmath") return posts;

  // Rank Math không nhúng SEO vào REST bài viết: lấy title/description đã render qua getHead
  // (giống hệt thứ Google thấy). Tuần tự để không dồn tải lên WordPress.
  const out: AuditPost[] = [];
  for (const post of posts) {
    const seo = await getSeoForWpUrl(post.link).catch(() => null);
    out.push({
      ...post,
      yoast_head_json: seo ? { title: seo.title, description: seo.description } : undefined,
    });
  }
  return out;
}

const normalize = (text: string) => slugify(text).replace(/-/g, " ");

function isInternalLink(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const host = new URL(href).host;
    return (
      host === new URL(siteConfig.url).host ||
      (!!env.wordpressUrl && host === new URL(env.wordpressUrl).host)
    );
  } catch {
    return false;
  }
}

export type PostAudit = { post: AuditPost; title: string; score: number; checks: Check[] };

/**
 * @param linkCheck kết quả `checkLinks()` (link hỏng / qua chuyển hướng) — tính ở trang vì cần
 *   chỉ mục mọi đường dẫn của website.
 */
export function auditPost(post: AuditPost, linkCheck?: LinkCheck): PostAudit {
  const seo = post.nextjs_seo;
  const html = post.content.rendered;
  const title = decodeEntities(post.title.rendered);
  const seoTitle = decodeEntities(post.yoast_head_json?.title ?? title);
  const description = decodeEntities(post.yoast_head_json?.description ?? "");
  const words = seo?.word_count ?? countWords(html);
  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imagesWithoutAlt = images.filter((img) => !/\balt=["'][^"']+["']/i.test(img)).length;
  const links = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const internalLinks = linkCheck?.internal ?? links.filter(isInternalLink).length;
  const focus = seo?.focus_keyword?.trim();

  const checks: Check[] = [];
  const add = (label: string, status: CheckStatus, detail?: string) =>
    checks.push({ label, status, detail });

  const tl = seoTitle.length;
  add(
    "Độ dài SEO title",
    tl >= 30 && tl <= 60 ? "ok" : tl > 70 || tl < 15 ? "error" : "warn",
    `${tl} ký tự (nên 30–60). "${seoTitle}"`,
  );

  const dl = description.length;
  add(
    "Meta description",
    dl === 0 ? "error" : dl >= 120 && dl <= 160 ? "ok" : "warn",
    dl === 0 ? "Chưa có — Google sẽ tự trích đoạn bất kỳ." : `${dl} ký tự (nên 120–160).`,
  );

  if (seo && seo.provider !== "none") {
    add(
      "Từ khoá chính (focus keyword)",
      focus ? "ok" : "warn",
      focus ? `"${focus}"` : "Chưa đặt từ khoá chính trong hộp SEO.",
    );
    if (focus) {
      add(
        "Từ khoá có trong SEO title",
        normalize(seoTitle).includes(normalize(focus)) ? "ok" : "warn",
        `Title: "${seoTitle}"`,
      );
    }
  }

  const image = seo?.image;
  add(
    "Ảnh đại diện",
    image ? "ok" : "error",
    image ? undefined : "Chưa có — thiếu ảnh khi chia sẻ và trong Google Discover.",
  );
  if (image) {
    add(
      "Alt ảnh đại diện",
      image.alt ? "ok" : "warn",
      image.alt ? `"${image.alt}"` : "Thư viện Media → điền Văn bản thay thế.",
    );
    add(
      "Kích thước ảnh đại diện ≥ 1200px",
      image.width >= 1200 ? "ok" : "warn",
      `${image.width}×${image.height} (Google Discover khuyến nghị rộng ≥ 1200px).`,
    );
  }
  add(
    "Ảnh trong bài có alt",
    imagesWithoutAlt === 0 ? "ok" : "warn",
    imagesWithoutAlt ? `${imagesWithoutAlt}/${images.length} ảnh thiếu alt.` : undefined,
  );
  add("Độ dài nội dung", words >= 300 ? "ok" : "warn", `${words} từ (nên ≥ 300).`);
  add(
    "Có tiêu đề H2",
    /<h2\b/i.test(html) ? "ok" : "warn",
    "Chia bài thành các mục H2 để có mục lục và dễ đọc.",
  );
  add(
    "Liên kết nội bộ",
    internalLinks > 0 ? "ok" : "warn",
    internalLinks
      ? `${internalLinks} liên kết.`
      : "Thêm ít nhất 1 liên kết tới bài/trang khác trên website.",
  );
  if (linkCheck) {
    const broken = linkCheck.issues.filter((i) => i.kind === "broken");
    const redirected = linkCheck.issues.filter((i) => i.kind === "redirect");
    const list = (items: LinkIssue[]) =>
      items
        .slice(0, 5)
        .map((i) => `"${i.text}" → ${i.detail}`)
        .join(" · ") + (items.length > 5 ? ` · …và ${items.length - 5} link khác` : "");
    add(
      "Không có link nội bộ hỏng",
      broken.length ? "error" : "ok",
      broken.length ? `${broken.length} link hỏng: ${list(broken)}` : undefined,
    );
    add(
      "Link không đi qua chuyển hướng",
      redirected.length ? "warn" : "ok",
      redirected.length ? list(redirected) : undefined,
    );
  }
  if (seo?.noindex) add("Đang noindex", "warn", "Bài không xuất hiện trên Google và sitemap.");

  const passed = checks.filter((c) => c.status === "ok").length;
  return { post, title, score: Math.round((passed / checks.length) * 100), checks };
}
