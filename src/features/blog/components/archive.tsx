import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { JsonLd } from "@/components/seo/json-ld";
import { routes } from "@/constants/routes";
import { getAllArchivePaths, getAuthorBySlug, getTermBySlug } from "@/services/wordpress/api";
import { decodeEntities, stripHtml, truncate } from "@/services/wordpress/html";
import { redirectIfMoved } from "@/services/wordpress/redirects";
import { getSeoForContent, toMetadata } from "@/services/wordpress/seo";
import { getSeoSettings } from "@/services/wordpress/settings";
import type { ArchiveKind, YoastHeadJson } from "@/types/wordpress";
import { Breadcrumbs, schemaHasBreadcrumb } from "./breadcrumbs";
import { PostList, PostListSkeleton } from "./post-list";

/**
 * Trang lưu trữ bài viết: /blog/category/<slug>/, /blog/tag/<slug>/, /blog/author/<slug>/
 * (+ /page/<n>/). SEO lấy từ plugin SEO của term / tác giả trong WordPress.
 */

const LABEL: Record<ArchiveKind, string> = {
  category: "Chuyên mục",
  tag: "Thẻ",
  author: "Tác giả",
};

type ArchiveParams = Promise<{ slug: string; page?: string }>;

type Archive = {
  kind: ArchiveKind;
  id: number;
  slug: string;
  name: string;
  description: string;
  link: string;
  yoast_head_json?: YoastHeadJson;
};

async function getArchive(kind: ArchiveKind, slug: string): Promise<Archive | null> {
  if (kind === "author") {
    const settings = await getSeoSettings();
    // Yoast / Rank Math: "Tắt trang lưu trữ tác giả"
    if (settings.archives.author.disabled) return null;
    const author = await getAuthorBySlug(slug);
    return author
      ? { kind, ...author, name: author.name, description: author.description ?? "" }
      : null;
  }
  const term = await getTermBySlug(kind, slug);
  return term
    ? { kind, ...term, name: decodeEntities(term.name), description: term.description ?? "" }
    : null;
}

function parsePage(value: string | undefined): number | null {
  if (value === undefined) return 1;
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : null;
}

/** Static params: vài mục đầu được prerender, còn lại ISR. Cache Components cần >= 1 phần tử. */
export async function archiveStaticParams(kind: ArchiveKind, paged = false) {
  const items = (await getAllArchivePaths(kind)).filter((item) => !item.noindex).slice(0, 20);
  // Trang 2+ chỉ tồn tại khi đủ bài → không prerender (placeholder để thoả Cache Components)
  if (paged) return [{ slug: "__placeholder__", page: "2" }];
  return items.length > 0
    ? items.map((item) => ({ slug: item.slug }))
    : [{ slug: "__placeholder__" }];
}

export async function archiveMetadata(kind: ArchiveKind, params: ArchiveParams): Promise<Metadata> {
  const { slug: rawSlug, page: rawPage } = await params;
  const slug = decodeURIComponent(rawSlug);
  const page = parsePage(rawPage) ?? 1;
  const archive = await getArchive(kind, slug);
  if (!archive) return { title: "Không tìm thấy", robots: { index: false } };

  const firstPage = routes.archive(kind, slug);
  const path = routes.archive(kind, slug, page);
  const metadata = toMetadata(await getSeoForContent(archive, firstPage), {
    title: `${LABEL[kind]}: ${archive.name}`,
    description: truncate(stripHtml(archive.description)) || undefined,
    path: firstPage,
  });

  if (page === 1) return metadata;
  // Trang 2+: canonical về chính nó, tiêu đề có số trang (tránh trùng title)
  const baseTitle =
    typeof metadata.title === "object" && metadata.title && "absolute" in metadata.title
      ? metadata.title.absolute
      : String(metadata.title ?? archive.name);
  return {
    ...metadata,
    title: { absolute: `${baseTitle} – Trang ${page}` },
    alternates: { ...metadata.alternates, canonical: path },
    openGraph: { ...metadata.openGraph, url: path },
  };
}

export function ArchivePage({ kind, params }: { kind: ArchiveKind; params: ArchiveParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<PostListSkeleton />}>
        <ArchiveView kind={kind} params={params} />
      </Suspense>
    </div>
  );
}

async function ArchiveView({ kind, params }: { kind: ArchiveKind; params: ArchiveParams }) {
  const { slug: rawSlug, page: rawPage } = await params;
  const slug = decodeURIComponent(rawSlug);
  const page = parsePage(rawPage);
  if (!page) notFound();
  if (rawPage !== undefined && page === 1) permanentRedirect(routes.archive(kind, slug));

  const archive = await getArchive(kind, slug);
  if (!archive) {
    await redirectIfMoved(routes.archive(kind, slug, page));
    notFound();
  }

  const settings = await getSeoSettings();
  const seo = await getSeoForContent(archive, routes.archive(kind, slug));
  const filter =
    kind === "category"
      ? { categoryId: archive.id }
      : kind === "tag"
        ? { tagId: archive.id }
        : { authorId: archive.id };

  return (
    <>
      <JsonLd data={seo?.schema} />
      <Breadcrumbs
        withSchema={!schemaHasBreadcrumb(seo?.schema)}
        items={[
          { name: settings.breadcrumbs.home ?? "Trang chủ", href: routes.home },
          { name: "Tin tức", href: routes.blog },
          { name: archive.name, href: page > 1 ? routes.archive(kind, slug) : undefined },
          ...(page > 1 ? [{ name: `Trang ${page}` }] : []),
        ]}
      />
      <header className="mt-6">
        <p className="text-sm font-medium text-primary">{LABEL[kind]}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{archive.name}</h1>
        {archive.description && (
          <p className="mt-3 max-w-2xl text-muted-foreground">{stripHtml(archive.description)}</p>
        )}
      </header>
      <div className="mt-8">
        <PostList page={page} filter={filter} hrefFor={(n) => routes.archive(kind, slug, n)} />
      </div>
    </>
  );
}
