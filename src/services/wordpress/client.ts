import "server-only";
import { env } from "@/config/env";
import { siteConfig } from "@/config/site";
import { isUploadPath, proxyUploadsEnabled } from "./uploads";

export type WpResponse<T> = { data: T; total: number; totalPages: number };

type WpFetchOptions = {
  /** Gửi Application Password (cần cho bài nháp / preview). */
  auth?: boolean;
  searchParams?: Record<string, string | number | undefined>;
};

let warnedMissingUrl = false;

export class WordPressError extends Error {
  override name = "WordPressError";
}

const MAX_ATTEMPTS = 2;

/**
 * Gọi WordPress REST API. Hàm này KHÔNG tự cache — cache đặt ở tầng api.ts bằng `"use cache"`.
 *
 * - Chưa cấu hình WORDPRESS_URL → `null` (dev/build vẫn chạy khi CMS chưa sẵn sàng)
 * - Lỗi 4xx (404, 401...) → `null`: kết quả xác định, cache được
 * - Lỗi mạng / timeout / 5xx → thử lại 1 lần rồi **throw**. Không trả `null` để tránh
 *   cache nhầm "không tìm thấy"; khi revalidate thất bại Next.js tiếp tục phục vụ bản cũ.
 */
export async function wpFetch<T>(
  path: string,
  { auth = false, searchParams = {} }: WpFetchOptions = {},
): Promise<WpResponse<T> | null> {
  if (!env.wordpressUrl) {
    if (!warnedMissingUrl) {
      console.warn("[wordpress] WORDPRESS_URL chưa được cấu hình — trả về dữ liệu rỗng.");
      warnedMissingUrl = true;
    }
    return null;
  }

  const url = new URL(`${env.wordpressUrl}/wp-json${path}`);
  for (const [key, value] of Object.entries(searchParams)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  // Khoá REST API (mu-plugin api-lock.php): chỉ server Next.js đọc được API của WordPress
  if (env.apiKey) headers["X-Nextjs-Key"] = env.apiKey;
  if (auth && env.appUser && env.appPassword) {
    headers.Authorization = `Basic ${Buffer.from(`${env.appUser}:${env.appPassword}`).toString("base64")}`;
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      // no-store: chỉ cache bằng "use cache" + tag ở api.ts. Nếu để fetch tự cache, response
      // nằm trong .next/cache/fetch-cache và bị tái dùng qua các lần build/deploy (dữ liệu cũ).
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
      if (res.status >= 400 && res.status < 500) {
        if (res.status !== 404) console.warn(`[wordpress] ${res.status} — ${url.pathname}`);
        return null;
      }
      if (!res.ok) throw new WordPressError(`${res.status} ${res.statusText} — ${url.pathname}`);
      return {
        data: (await res.json()) as T,
        total: Number(res.headers.get("X-WP-Total") ?? 0),
        totalPages: Number(res.headers.get("X-WP-TotalPages") ?? 1),
      };
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new WordPressError(`Không gọi được WordPress ${url.pathname}`, { cause: lastError });
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Đường dẫn thuộc về WordPress (admin, API, file tĩnh) — không đổi domain. */
function isWordPressAsset(path: string): boolean {
  const clean = path.split(/[?#]/)[0];
  if (/^\/(wp-[a-z-]+|app\/uploads|xmlrpc\.php)(\/|$)/i.test(clean)) return true;
  // File có phần mở rộng (ảnh, pdf, video, css...) — trừ trang .html
  return /\.[a-z0-9]{2,5}$/i.test(clean) && !/\.html?$/i.test(clean);
}

/**
 * Đổi URL WordPress sang domain Next.js (canonical, og:url, schema, link & ảnh trong bài).
 * - Trang → domain Next.js
 * - File trong uploads (ảnh, PDF...) → domain Next.js (được proxy, xem uploads.ts)
 * - Tài nguyên khác (/wp-includes, /wp-json, /wp-admin...) giữ nguyên domain WordPress
 * Hỗ trợ cả chuỗi JSON có dấu "/" escape thành "\/".
 */
export function rewriteWpUrls(input: string): string {
  if (!env.wordpressUrl) return input;
  const { host, pathname } = new URL(env.wordpressUrl);
  const base = escapeRegExp(`${host}${pathname === "/" ? "" : pathname}`);
  const pattern = new RegExp(`https?:(?:\\\\?/){2}${base}((?:\\\\/|[^\\s"'<>\\\\])*)`, "g");
  const proxyUploads = proxyUploadsEnabled();

  return input.replace(pattern, (match, rawPath: string) => {
    const escaped = match.includes("\\/");
    const path = rawPath.replace(/\\\//g, "/");
    if (path && !path.startsWith("/") && !path.startsWith("?") && !path.startsWith("#")) {
      return match; // host khác chỉ trùng tiền tố (vd cms.example.com.vn)
    }
    const proxied = proxyUploads && isUploadPath(path);
    if (!proxied && isWordPressAsset(path)) return match;
    // Permalink WordPress là /blog/..., website công khai dùng /tin-tuc/...
    const url = `${siteConfig.url}${path.replace(/^\/blog(?=\/|$)/, "/tin-tuc")}`;
    return escaped ? url.replace(/\//g, "\\/") : url;
  });
}

/** Đường dẫn tương đối của một URL WordPress (vd `https://cms.x/blog/abc/` → `/blog/abc/`). */
export function wpPathname(link: string): string {
  try {
    return new URL(link).pathname;
  } catch {
    return "/";
  }
}
