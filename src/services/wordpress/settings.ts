import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { wpTags } from "./api";
import { wpFetch } from "./client";
import type { WpSeoSettings } from "@/types/wordpress";

/** Giá trị dùng khi WordPress chưa cấu hình hoặc chưa cài mu-plugin. */
export const DEFAULT_SEO_SETTINGS: WpSeoSettings = {
  plugin_version: null,
  provider: "none",
  blog_public: true,
  locale: "vi",
  timezone: "Asia/Ho_Chi_Minh",
  posts_per_page: 12,
  permalink_structure: "/blog/%postname%/",
  category_base: "blog/category",
  tag_base: "blog/tag",
  verification: {},
  social: [],
  organization: null,
  breadcrumbs: { enabled: true, home: null, separator: null },
  archives: {
    category: { noindex: false },
    post_tag: { noindex: false },
    author: { noindex: false, disabled: false },
  },
};

/**
 * Thiết lập SEO toàn cục từ WordPress (mu-plugin `/nextjs/v1/seo`).
 * Chỉ thiết lập SEO — tên site, logo, menu do Next.js quản lý.
 */
export async function getSeoSettings(): Promise<WpSeoSettings> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.settings);

  const res = await wpFetch<Partial<WpSeoSettings>>("/nextjs/v1/seo");
  if (!res) return DEFAULT_SEO_SETTINGS;

  const data = res.data;
  return {
    ...DEFAULT_SEO_SETTINGS,
    ...data,
    posts_per_page: Math.min(Math.max(Number(data.posts_per_page) || 12, 1), 100),
    breadcrumbs: { ...DEFAULT_SEO_SETTINGS.breadcrumbs, ...data.breadcrumbs },
    archives: { ...DEFAULT_SEO_SETTINGS.archives, ...data.archives },
  };
}
