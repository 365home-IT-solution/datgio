import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { wpFetch } from "./client";
import type {
  Paginated,
  WpAuthor,
  WpContent,
  WpPost,
  WpPostSummary,
  WpTerm,
} from "@/types/wordpress";

/**
 * Cache tag dùng chung với webhook /api/revalidate.
 * WordPress chỉ quản lý bài viết + SEO; trang nghiệp vụ thuộc Next.js.
 */
export const wpTags = {
  /** Toàn bộ dữ liệu WordPress (nút "Xoá cache" trong admin, đổi thiết lập) */
  all: "wp",
  posts: "wp:posts",
  post: (slug: string) => `wp:post:${slug}`,
  /** Chuyên mục, thẻ, tác giả */
  archives: "wp:archives",
  sitemap: "wp:sitemap",
  seo: "wp:seo",
  /** Thiết lập SEO toàn cục (`/nextjs/v1/seo`) */
  settings: "wp:settings",
  /** SEO của trang nghiệp vụ Next.js (post type `seo_page`) */
  seoPages: "wp:seo-pages",
  redirects: "wp:redirects",
} as const;

const EMBED = { _embed: "author,wp:featuredmedia,wp:term" };

export type PostFilter = {
  categoryId?: number;
  tagId?: number;
  authorId?: number;
  exclude?: number[];
};

/**
 * Trường cho danh sách bài (thẻ bài, RSS, bài liên quan). KHÔNG lấy nội dung và `_embed`:
 * 9 bài từ ~507 KB còn ~13 KB. Ảnh đại diện nằm trong `nextjs_seo.image`, og:image của Yoast
 * làm dự phòng; tên tác giả lấy từ getAuthorNames().
 */
const LIST_FIELDS = [
  "id",
  "slug",
  "type",
  "link",
  "date",
  "date_gmt",
  "modified",
  "modified_gmt",
  "title",
  "excerpt",
  "categories",
  "tags",
  "author",
  "featured_media",
  "nextjs_seo",
  "yoast_head_json.og_image",
].join(",");

export async function getPosts(
  options: { page?: number; perPage?: number } & PostFilter = {},
): Promise<Paginated<WpPostSummary>> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.posts);
  const { page = 1, perPage = 10, categoryId, tagId, authorId, exclude } = options;

  const res = await wpFetch<WpPostSummary[]>("/wp/v2/posts", {
    searchParams: {
      _fields: LIST_FIELDS,
      page,
      per_page: perPage,
      categories: categoryId,
      tags: tagId,
      author: authorId,
      exclude: exclude?.length ? exclude.join(",") : undefined,
    },
  });
  return { items: res?.data ?? [], total: res?.total ?? 0, totalPages: res?.totalPages ?? 0 };
}

export async function getPostBySlug(slug: string): Promise<WpPost | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.post(slug));

  const res = await wpFetch<WpPost[]>("/wp/v2/posts", { searchParams: { ...EMBED, slug } });
  return res?.data[0] ?? null;
}

/** Bài liên quan: cùng chuyên mục chính (do Yoast / Rank Math chọn), trừ bài hiện tại. */
export async function getRelatedPosts(post: WpPost, limit = 3): Promise<WpPostSummary[]> {
  const categoryId = post.nextjs_seo?.primary_category?.id ?? post.categories?.[0];
  if (!categoryId) return [];
  const { items } = await getPosts({ categoryId, perPage: limit, exclude: [post.id] });
  return items;
}

export type PostPath = {
  id: number;
  slug: string;
  link: string;
  modified: string;
  modified_gmt: string;
  /** Ngày đăng (GMT) — cho biểu đồ bài theo tháng */
  date_gmt: string;
  /** noindex hiệu lực (mu-plugin `nextjs_seo`, hoặc Yoast `yoast_head_json.robots`) */
  noindex: boolean;
  image: string | null;
};

type RawPostPath = Omit<PostPath, "noindex" | "image"> & {
  nextjs_seo?: { noindex?: boolean; image?: { url: string } | null };
  yoast_head_json?: { robots?: { index?: string }; og_image?: { url: string }[] };
};

/** Mọi bài đã xuất bản — cho sitemap và generateStaticParams. */
export async function getAllPostPaths(): Promise<PostPath[]> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.posts, wpTags.sitemap);

  const out: PostPath[] = [];
  const MAX_PAGES = 50; // 5.000 bài — tách sitemap (generateSitemaps) nếu lớn hơn
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await wpFetch<RawPostPath[]>("/wp/v2/posts", {
      searchParams: {
        page,
        per_page: 100,
        _fields:
          "id,slug,link,date_gmt,modified,modified_gmt,nextjs_seo.noindex,nextjs_seo.image,yoast_head_json.robots,yoast_head_json.og_image",
      },
    });
    if (!res) break;
    for (const p of res.data) {
      out.push({
        id: p.id,
        slug: p.slug,
        link: p.link,
        modified: p.modified,
        modified_gmt: p.modified_gmt,
        date_gmt: p.date_gmt,
        noindex: p.nextjs_seo?.noindex ?? p.yoast_head_json?.robots?.index === "noindex",
        image: p.nextjs_seo?.image?.url ?? p.yoast_head_json?.og_image?.[0]?.url ?? null,
      });
    }
    if (page >= res.totalPages) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Chuyên mục, thẻ, tác giả                                            */
/* ------------------------------------------------------------------ */

const TAXONOMY_REST = { category: "categories", tag: "tags" } as const;

/** id → tên/slug tác giả (cho RSS / danh sách không nhúng `_embed`). */
export async function getAuthorNames(): Promise<Record<number, { name: string; slug: string }>> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.archives);

  const res = await wpFetch<{ id: number; name: string; slug: string }[]>("/wp/v2/users", {
    searchParams: { per_page: 100, _fields: "id,name,slug" },
  });
  return Object.fromEntries((res?.data ?? []).map((u) => [u.id, { name: u.name, slug: u.slug }]));
}

export async function getTermBySlug(
  kind: "category" | "tag",
  slug: string,
): Promise<WpTerm | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.archives);

  const res = await wpFetch<WpTerm[]>(`/wp/v2/${TAXONOMY_REST[kind]}`, { searchParams: { slug } });
  return res?.data[0] ?? null;
}

export async function getAuthorBySlug(slug: string): Promise<WpAuthor | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.archives);

  const res = await wpFetch<WpAuthor[]>("/wp/v2/users", { searchParams: { slug } });
  return res?.data[0] ?? null;
}

export type ArchivePath = { slug: string; link: string; count: number; noindex: boolean };

type RawArchivePath = Omit<ArchivePath, "noindex" | "count"> & {
  count?: number;
  yoast_head_json?: { robots?: { index?: string } };
};

/** Mọi chuyên mục / thẻ có bài, hoặc mọi tác giả có bài — cho sitemap và static params. */
export async function getAllArchivePaths(kind: "category" | "tag" | "author") {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.archives, wpTags.sitemap);

  const endpoint = kind === "author" ? "/wp/v2/users" : `/wp/v2/${TAXONOMY_REST[kind]}`;
  const out: ArchivePath[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await wpFetch<RawArchivePath[]>(endpoint, {
      searchParams: {
        page,
        per_page: 100,
        ...(kind !== "author" && { hide_empty: "true" }),
        _fields: "slug,link,count,yoast_head_json.robots",
      },
    });
    if (!res) break;
    for (const item of res.data) {
      out.push({
        slug: item.slug,
        link: item.link,
        count: item.count ?? 1,
        noindex: item.yoast_head_json?.robots?.index === "noindex",
      });
    }
    if (page >= res.totalPages) break;
  }
  return out;
}

/**
 * Nội dung xem trước (draft/pending/autosave) — KHÔNG cache, cần Application Password.
 * Chỉ gọi khi Draft Mode đang bật.
 */
export async function getPreviewPost(id: number): Promise<WpContent | null> {
  const res = await wpFetch<WpContent>(`/wp/v2/posts/${id}`, {
    auth: true,
    searchParams: { ...EMBED, context: "edit" },
  });
  if (!res) return null;
  const content = res.data;

  // Bài đã xuất bản đang được sửa: bản autosave mới nhất chứa nội dung chưa lưu.
  const autosaves = await wpFetch<WpContent[]>(`/wp/v2/posts/${id}/autosaves`, {
    auth: true,
    searchParams: { context: "edit" },
  });
  const latest = autosaves?.data[0];
  if (latest && new Date(`${latest.modified_gmt}Z`) > new Date(`${content.modified_gmt}Z`)) {
    return { ...content, title: latest.title, content: latest.content, excerpt: latest.excerpt };
  }
  return content;
}

export type WpSiteInfo = { name: string; description: string; url: string; home: string };

export async function getSiteInfo(): Promise<WpSiteInfo | null> {
  "use cache";
  cacheLife("cms");
  cacheTag(wpTags.all, wpTags.seo);

  const res = await wpFetch<WpSiteInfo>("/", {
    searchParams: { _fields: "name,description,url,home" },
  });
  return res?.data ?? null;
}
