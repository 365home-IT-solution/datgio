import Link from "next/link";
import { notFound } from "next/navigation";
import { routes } from "@/constants/routes";
import { getPosts, type PostFilter } from "@/services/wordpress/api";
import { getSeoSettings } from "@/services/wordpress/settings";
import { PostCard } from "./post-card";

/**
 * Danh sách bài viết có phân trang. Số bài/trang theo WordPress (Cài đặt → Đọc).
 * Dữ liệu được cache (`use cache` trong getPosts / getSeoSettings).
 */
export async function PostList({
  page,
  filter,
  hrefFor = routes.blogPage,
}: {
  page: number;
  /** Lọc theo chuyên mục / thẻ / tác giả */
  filter?: PostFilter;
  /** Link phân trang (mặc định /blog/page/n/) */
  hrefFor?: (page: number) => string;
}) {
  const { posts_per_page } = await getSeoSettings();
  const { items, totalPages } = await getPosts({ page, perPage: posts_per_page, ...filter });
  if (page > 1 && items.length === 0) notFound();

  if (items.length === 0) {
    return <p className="text-muted-foreground">Chưa có bài viết nào.</p>;
  }

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((post, index) => (
          <PostCard key={post.id} post={post} priority={index === 0} />
        ))}
      </div>
      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="mt-10 flex items-center justify-center gap-4">
          {page > 1 && (
            <Link href={hrefFor(page - 1)} rel="prev" className="text-sm hover:underline">
              ← Trang trước
            </Link>
          )}
          <span className="text-sm text-muted-foreground">
            Trang {page}/{totalPages}
          </span>
          {page < totalPages && (
            <Link href={hrefFor(page + 1)} rel="next" className="text-sm hover:underline">
              Trang sau →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

export function PostListSkeleton() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-72 animate-pulse rounded-3xl bg-muted" />
      ))}
    </div>
  );
}
