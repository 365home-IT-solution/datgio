/**
 * Redirect quản lý trong WordPress → `redirects()` của next.config (301/308 thật ở tầng routing).
 * Chạy lúc build / khởi động, nên KHÔNG import module server-only hay alias "@/".
 * Redirect thêm sau khi deploy được xử lý lúc chạy bởi `resolveRedirect()` (src/services/wordpress/redirects.ts).
 */

type WpRedirect = {
  source: string;
  destination: string | null;
  status: number;
  origin: string;
};

export type NextRedirect = {
  source: string;
  destination: string;
  statusCode: 301 | 302 | 307 | 308;
};

/** Next.js dùng path-to-regexp: chỉ nhận đường dẫn không chứa ký tự đặc biệt (:, (, *, ?...). */
const SAFE_SOURCE = /^\/[A-Za-z0-9\-._~%/]*$/;
/** Giới hạn để không làm chậm routing (Vercel giới hạn ~2.048 route). Phần dư xử lý lúc chạy. */
const MAX_REDIRECTS = 1000;

export async function wordpressRedirects(): Promise<NextRedirect[]> {
  const wp = process.env.WORDPRESS_URL?.replace(/\/+$/, "");
  if (!wp) return [];

  try {
    const key = process.env.WORDPRESS_API_KEY;
    const res = await fetch(`${wp}/wp-json/nextjs/v1/redirects`, {
      headers: key ? { "X-Nextjs-Key": key } : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      if (res.status !== 404) console.warn(`[redirects] WordPress trả ${res.status}`);
      return [];
    }
    const items = (await res.json()) as WpRedirect[];
    const wpUrl = new URL(wp);

    const redirects = items.flatMap((item): NextRedirect[] => {
      if (!item.destination || !SAFE_SOURCE.test(item.source)) return [];
      if (![301, 302, 307, 308].includes(item.status)) return [];
      return [
        {
          source: item.source,
          destination: toNextDestination(item.destination, wpUrl),
          statusCode: item.status as NextRedirect["statusCode"],
        },
      ];
    });

    if (redirects.length > MAX_REDIRECTS) {
      console.warn(
        `[redirects] ${redirects.length} redirect, chỉ nạp ${MAX_REDIRECTS} lúc build; phần còn lại xử lý lúc chạy.`,
      );
    }
    return redirects.slice(0, MAX_REDIRECTS);
  } catch (error) {
    console.warn("[redirects] Không tải được redirect từ WordPress:", error);
    return [];
  }
}

/** URL trên domain WordPress → đường dẫn tương đối trên Next.js; URL ngoài giữ nguyên. */
function toNextDestination(destination: string, wpUrl: URL): string {
  if (destination.startsWith("/")) return destination;
  try {
    const url = new URL(destination);
    if (url.host === wpUrl.host) return `${url.pathname}${url.search}${url.hash}`;
    return url.toString();
  } catch {
    return `/${destination.replace(/^\/+/, "")}`;
  }
}
