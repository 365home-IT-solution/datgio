/** Kiểu dữ liệu WordPress REST API (chỉ các trường dự án dùng). */

export type Rendered = { rendered: string; raw?: string };

export type WpMedia = {
  id: number;
  source_url: string;
  alt_text: string;
  media_details?: { width?: number; height?: number };
};

export type WpTerm = {
  id: number;
  name: string;
  slug: string;
  taxonomy: string;
  link: string;
  description?: string;
  count?: number;
  yoast_head_json?: YoastHeadJson;
};

export type WpAuthor = {
  id: number;
  name: string;
  slug: string;
  link: string;
  description?: string;
  avatar_urls?: Record<string, string>;
  yoast_head_json?: YoastHeadJson;
};

/** Loại trang lưu trữ bài viết. */
export type ArchiveKind = "category" | "tag" | "author";

/** Trường `yoast_head_json` do Yoast SEO thêm vào REST API. */
export type YoastHeadJson = {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: {
    index?: string;
    follow?: string;
    "max-snippet"?: string;
    "max-image-preview"?: string;
    "max-video-preview"?: string;
  };
  og_locale?: string;
  og_type?: string;
  og_title?: string;
  og_description?: string;
  og_url?: string;
  og_site_name?: string;
  og_image?: { url: string; width?: number; height?: number; type?: string }[];
  article_published_time?: string;
  article_modified_time?: string;
  author?: string;
  twitter_card?: string;
  twitter_title?: string;
  twitter_description?: string;
  twitter_image?: string;
  schema?: unknown;
};

export type WpContent = {
  id: number;
  /** Giờ địa phương của site, KHÔNG có múi giờ — dùng `date_gmt` để tính toán. */
  date: string;
  modified: string;
  date_gmt: string;
  modified_gmt: string;
  slug: string;
  generated_slug?: string;
  status: string;
  type: string;
  link: string;
  title: Rendered;
  content: Rendered;
  excerpt: Rendered;
  featured_media: number;
  author?: number;
  categories?: number[];
  tags?: number[];
  yoast_head_json?: YoastHeadJson;
  /** Field do mu-plugin `nextjs-headless` thêm vào. */
  nextjs_seo?: PostSeoField;
  _embedded?: {
    author?: WpAuthor[];
    "wp:featuredmedia"?: WpMedia[];
    "wp:term"?: WpTerm[][];
  };
};

/** REST field `nextjs_seo` (mu-plugin): SEO đã chuẩn hoá cho Yoast / Rank Math. */
export type PostSeoField = {
  provider: "yoast" | "rankmath" | "none";
  noindex: boolean;
  nofollow: boolean;
  canonical: string | null;
  has_custom_title: boolean;
  has_custom_description: boolean;
  focus_keyword: string | null;
  breadcrumb_title: string | null;
  primary_category: { id: number; name: string; slug: string } | null;
  image: { url: string; width: number; height: number; alt: string } | null;
  word_count: number;
};

/** GET /wp-json/nextjs/v1/seo — thiết lập SEO toàn cục. */
export type WpSeoSettings = {
  /** `null` khi WordPress chưa cài mu-plugin (đang dùng giá trị mặc định). */
  plugin_version: string | null;
  /** Tên site trong WordPress — Yoast/Rank Math ghép vào title (%%sitename%%) */
  site_name?: string;
  provider: "yoast" | "rankmath" | "none";
  blog_public: boolean;
  locale: string;
  timezone: string;
  posts_per_page: number;
  permalink_structure: string;
  category_base: string;
  tag_base: string;
  verification: Partial<Record<"google" | "bing" | "yandex" | "baidu" | "pinterest", string>>;
  social: string[];
  organization: {
    type: "Organization" | "Person";
    name: string | null;
    logo: string | null;
  } | null;
  breadcrumbs: { enabled: boolean; home: string | null; separator: string | null };
  archives: {
    category: { noindex: boolean };
    post_tag: { noindex: boolean };
    author: { noindex: boolean; disabled: boolean };
  };
};

export type WpPost = WpContent;

/** Bài trong danh sách: không có nội dung (lấy bằng `_fields` để nhẹ, xem api.ts). */
export type WpPostSummary = Omit<WpContent, "content"> & { content?: Rendered };

export type Paginated<T> = { items: T[]; total: number; totalPages: number };

/** SEO đã chuẩn hoá, không phụ thuộc plugin (Yoast / Rank Math). */
export type SeoData = {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: {
    index: boolean;
    follow: boolean;
    maxSnippet?: number;
    maxImagePreview?: "none" | "standard" | "large";
    maxVideoPreview?: number;
  };
  openGraph?: {
    type?: string;
    title?: string;
    description?: string;
    url?: string;
    siteName?: string;
    locale?: string;
    images?: { url: string; width?: number; height?: number; type?: string }[];
    publishedTime?: string;
    modifiedTime?: string;
  };
  twitter?: { card?: string; title?: string; description?: string; image?: string };
  /** JSON-LD (schema.org) xuất từ plugin SEO. */
  schema?: unknown;
};
