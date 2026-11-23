import Image from "next/image";
import Link from "next/link";
import { routes } from "@/constants/routes";
import {
  featuredImage,
  formatDate,
  postExcerpt,
  postTitle,
  publishedAt,
} from "@/services/wordpress/format";
import { getSeoSettings } from "@/services/wordpress/settings";
import type { WpPostSummary } from "@/types/wordpress";

/**
 * @param priority Card nằm trong màn hình đầu tiên (ảnh có thể là LCP) →
 *   Priority Hint `fetchPriority="high"` + `loading="eager"`. Chỉ bật cho 1–2 card đầu.
 */
export async function PostCard({
  post,
  priority = false,
}: {
  post: WpPostSummary;
  priority?: boolean;
}) {
  const image = featuredImage(post);
  const href = routes.post(post.slug);
  const { timezone } = await getSeoSettings();
  const published = publishedAt(post);

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border bg-background">
      {image && (
        <Link href={href} tabIndex={-1} aria-hidden className="block aspect-video overflow-hidden">
          <Image
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            fetchPriority={priority ? "high" : "auto"}
            loading={priority ? "eager" : "lazy"}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col p-5">
        <time dateTime={published} className="text-xs text-muted-foreground">
          {formatDate(published, timezone)}
        </time>
        <h3 className="mt-2 text-lg leading-snug font-semibold">
          <Link href={href} className="hover:text-primary">
            {postTitle(post)}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{postExcerpt(post)}</p>
      </div>
    </article>
  );
}
