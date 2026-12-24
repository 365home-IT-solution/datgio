import Image from "next/image";
import Link from "next/link";
import { routes } from "@/constants/routes";
import {
  featuredImage,
  formatDate,
  modifiedAt,
  postAuthorInfo,
  postHtml,
  postTags,
  postTitle,
  primaryCategory,
  publishedAt,
} from "@/services/wordpress/format";
import { decodeEntities } from "@/services/wordpress/html";
import { getSeoSettings } from "@/services/wordpress/settings";
import { addHeadingIds, countWords, readingMinutes } from "@/services/wordpress/toc";
import type { WpContent } from "@/types/wordpress";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";
import { TableOfContents } from "./table-of-contents";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Bài viết WordPress. Nội dung HTML đến từ biên tập viên (nguồn tin cậy) nên render trực tiếp.
 *
 * SEO trên trang: breadcrumb, chuyên mục chính, `<time>` xuất bản/cập nhật (ISO UTC),
 * thời gian đọc, mục lục có neo, thẻ, hộp tác giả — tất cả link nội bộ tới trang lưu trữ.
 */
export async function PostArticle({
  content,
  breadcrumbSchema = true,
  children,
}: {
  content: WpContent;
  /** false khi schema của plugin SEO đã có BreadcrumbList */
  breadcrumbSchema?: boolean;
  /** Nội dung thêm cuối bài (vd bài liên quan) */
  children?: React.ReactNode;
}) {
  const settings = await getSeoSettings();
  const { timezone } = settings;
  const title = postTitle(content);
  const published = publishedAt(content);
  const modified = modifiedAt(content);
  const wasUpdated = Date.parse(modified) - Date.parse(published) > DAY;
  const image = featuredImage(content);
  const category = primaryCategory(content);
  const tags = postTags(content);
  const author = postAuthorInfo(content);
  const authorArchive = !settings.archives.author.disabled;
  const { html, headings } = addHeadingIds(postHtml(content));
  const minutes = readingMinutes(content.nextjs_seo?.word_count ?? countWords(html));

  const crumbs: Crumb[] = [
    { name: settings.breadcrumbs.home ?? "Trang chủ", href: routes.home },
    { name: "Tin tức", href: routes.blog },
    ...(category ? [{ name: category.name, href: routes.archive("category", category.slug) }] : []),
    { name: content.nextjs_seo?.breadcrumb_title ?? title },
  ];

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <Breadcrumbs items={crumbs} withSchema={breadcrumbSchema} />

      <header className="mt-6">
        {category && (
          <Link
            href={routes.archive("category", category.slug)}
            className="text-sm font-medium text-primary hover:underline"
          >
            {category.name}
          </Link>
        )}
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {author &&
            (authorArchive ? (
              <Link
                href={routes.archive("author", author.slug)}
                rel="author"
                className="hover:underline"
              >
                {author.name}
              </Link>
            ) : (
              <span>{author.name}</span>
            ))}
          {author && <span aria-hidden>·</span>}
          <time dateTime={published}>{formatDate(published, timezone)}</time>
          {wasUpdated && (
            <>
              <span aria-hidden>·</span>
              <span>
                Cập nhật <time dateTime={modified}>{formatDate(modified, timezone)}</time>
              </span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{minutes} phút đọc</span>
        </p>
      </header>

      {image && (
        <Image
          src={image.src}
          alt={image.alt}
          width={image.width}
          height={image.height}
          sizes="(min-width: 768px) 768px, 100vw"
          // Ảnh đại diện là phần tử LCP của trang bài viết → Priority Hint cao, không lazy
          fetchPriority="high"
          loading="eager"
          className="mt-8 w-full rounded-3xl"
        />
      )}

      <TableOfContents headings={headings} />

      <div
        className="prose mt-8 max-w-none prose-neutral dark:prose-invert prose-a:text-primary prose-img:rounded-3xl [&_:is(h2,h3)]:scroll-mt-24"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {tags.length > 0 && (
        <ul aria-label="Thẻ" className="mt-10 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag.id}>
              <Link
                href={routes.archive("tag", tag.slug)}
                rel="tag"
                className="inline-block rounded-full border px-3 py-1 text-sm hover:bg-muted"
              >
                #{decodeEntities(tag.name)}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {author && (
        <aside aria-label="Tác giả" className="mt-10 flex gap-4 rounded-3xl border p-5">
          {author.avatar && (
            // eslint-disable-next-line @next/next/no-img-element -- avatar Gravatar nhỏ, không cần tối ưu
            <img
              src={author.avatar}
              alt=""
              width={56}
              height={56}
              loading="lazy"
              className="size-14 shrink-0 rounded-full"
            />
          )}
          <div>
            <p className="font-semibold">
              {authorArchive ? (
                <Link
                  href={routes.archive("author", author.slug)}
                  rel="author"
                  className="hover:underline"
                >
                  {author.name}
                </Link>
              ) : (
                author.name
              )}
            </p>
            {author.description && (
              <p className="mt-1 text-sm text-muted-foreground">{author.description}</p>
            )}
          </div>
        </aside>
      )}

      {children}
    </article>
  );
}

export function PostArticleSkeleton() {
  return (
    <div className="mx-auto max-w-3xl animate-pulse px-4 py-10">
      <div className="h-4 w-56 rounded-full bg-muted" />
      <div className="mt-6 h-10 w-3/4 rounded-full bg-muted" />
      <div className="mt-4 h-4 w-40 rounded-full bg-muted" />
      <div className="mt-8 aspect-video rounded-3xl bg-muted" />
    </div>
  );
}
