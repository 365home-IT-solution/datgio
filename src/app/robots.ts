import type { MetadataRoute } from "next";
import { absoluteUrl, siteConfig } from "@/config/site";
import { getSeoSettings } from "@/services/wordpress/settings";

/**
 * robots.txt. WordPress → Cài đặt → Đọc → "Ngăn chặn công cụ tìm kiếm" (blog_public = 0)
 * chặn toàn bộ site (dùng cho staging / trước khi ra mắt).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSeoSettings();

  if (!settings.blog_public) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin/", "/api/", "/preview/", "/partner/"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteConfig.url,
  };
}
