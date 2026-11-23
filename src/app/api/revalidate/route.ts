import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/config/env";
import { safeEqual } from "@/lib/security";
import { wpTags } from "@/services/wordpress/api";

type Payload = {
  /** post_type WordPress: "post" | "seo_page", hoặc "all" khi đổi thiết lập / chuyên mục */
  type?: string;
  slug?: string;
  previous_slug?: string;
};

/**
 * Webhook từ WordPress (mu-plugin `nextjs-headless`) khi bài / SEO / thiết lập thay đổi.
 * Header: `x-revalidate-secret: <WORDPRESS_REVALIDATE_SECRET>`.
 */
export async function POST(request: NextRequest) {
  if (!safeEqual(request.headers.get("x-revalidate-secret"), env.revalidateSecret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Payload;
  const tags = new Set<string>();

  if (body.type === "post") {
    // Bài thay đổi: danh sách, chuyên mục/thẻ/tác giả (số bài), sitemap, redirect (đổi slug)
    tags.add(wpTags.posts).add(wpTags.archives).add(wpTags.sitemap).add(wpTags.redirects);
    for (const slug of [body.slug, body.previous_slug]) {
      if (slug) tags.add(wpTags.post(slug));
    }
  } else if (body.type === "seo_page") {
    tags.add(wpTags.seoPages).add(wpTags.sitemap);
  } else {
    // "all" hoặc không rõ: thiết lập SEO, permalink, chuyên mục, tác giả, redirect...
    tags.add(wpTags.all);
  }

  // Hết hạn NGAY (không stale-while-revalidate): với "max", lần render lại đầu tiên vẫn đọc
  // dữ liệu cũ → trang từng là 404 (truy cập trước khi đăng) bị cache metadata noindex của
  // 404 kèm nội dung mới. Webhook chỉ chạy khi biên tập viên lưu, nên chi phí chờ là nhỏ.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });

  return NextResponse.json({ ok: true, revalidated: [...tags], now: Date.now() });
}
