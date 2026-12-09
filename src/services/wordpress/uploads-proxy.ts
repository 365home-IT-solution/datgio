import "server-only";
import { env } from "@/config/env";
import { siteConfig } from "@/config/site";
import { proxyUploadsEnabled } from "./uploads";

/** Header từ WordPress được chuyển tiếp cho trình duyệt. */
const PASS_THROUGH = [
  "content-type",
  "content-length",
  "etag",
  "last-modified",
  "accept-ranges",
  "content-range",
];
/** Header điều kiện / range từ trình duyệt gửi sang WordPress. */
const FORWARD = ["if-none-match", "if-modified-since", "range"];

/**
 * Proxy một file trong thư mục uploads của WordPress qua domain chính.
 * Cache: trình duyệt 1 ngày, CDN 30 ngày (+ stale-while-revalidate) — file upload hiếm khi đổi.
 */
export async function proxyUpload(
  request: Request,
  prefix: string,
  segments: string[],
): Promise<Response> {
  // WordPress cùng địa chỉ với website mà request vẫn tới đây nghĩa là máy chủ web không phục vụ thư mục uploads:
  // chuyển tiếp nữa thì website tự gọi lại mình
  if (
    !proxyUploadsEnabled() ||
    !env.wordpressUrl ||
    new URL(env.wordpressUrl).host === new URL(siteConfig.url).host
  )
    return new Response("Not found", { status: 404 });
  if (segments.some((s) => s === ".." || s === "." || s.includes("\\"))) {
    return new Response("Bad request", { status: 400 });
  }

  const upstream = `${env.wordpressUrl}${prefix}${segments.map(encodeURIComponent).join("/")}`;
  const headers = new Headers();
  for (const name of FORWARD) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let res: Response;
  try {
    res = await fetch(upstream, {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers,
      redirect: "manual", // không đi theo redirect của WordPress (tránh lộ domain CMS)
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    return new Response("Upstream error", { status: 502 });
  }

  if (res.status === 304) {
    return new Response(null, { status: 304, headers: cacheHeaders(res) });
  }
  if (!res.ok && res.status !== 206) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }

  return new Response(request.method === "HEAD" ? null : res.body, {
    status: res.status,
    headers: cacheHeaders(res),
  });
}

function cacheHeaders(res: Response): Headers {
  const out = new Headers({
    "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of PASS_THROUGH) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  return out;
}
