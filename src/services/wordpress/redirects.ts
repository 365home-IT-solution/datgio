import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { permanentRedirect, redirect, RedirectType } from "next/navigation";
import { siteConfig } from "@/config/site";
import { wpTags } from "./api";
import { rewriteWpUrls, wpFetch } from "./client";

type ResolveResult = { source: string; destination: string | null; status: number };

/**
 * Hỏi WordPress đích cho một URL không tồn tại: redirect trong Yoast Premium / Rank Math /
 * Redirection, slug cũ của bài, hoặc bài cùng slug sau khi đổi cấu trúc permalink.
 */
export async function resolveRedirect(
  path: string,
): Promise<{ destination: string; permanent: boolean } | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.redirects);

  const res = await wpFetch<ResolveResult>("/nextjs/v1/resolve", { searchParams: { path } });
  const destination = res?.data.destination;
  if (!destination) return null;

  // Domain WordPress → domain Next, rồi về đường dẫn tương đối nếu cùng site
  const rewritten = rewriteWpUrls(destination);
  const target = rewritten.startsWith(siteConfig.url)
    ? rewritten.slice(siteConfig.url.length) || "/"
    : rewritten;
  if (target === path) return null; // tránh vòng lặp

  return { destination: target, permanent: [301, 308].includes(res.data.status) };
}

/**
 * Gọi ngay trước `notFound()`: nếu WordPress biết URL này đã chuyển đi đâu thì redirect.
 */
export async function redirectIfMoved(path: string): Promise<void> {
  const found = await resolveRedirect(path).catch(() => null);
  if (!found) return;
  if (found.permanent) permanentRedirect(found.destination, RedirectType.replace);
  redirect(found.destination, RedirectType.replace);
}
