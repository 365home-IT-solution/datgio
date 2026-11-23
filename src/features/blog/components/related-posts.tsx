import { getRelatedPosts } from "@/services/wordpress/api";
import type { WpPost } from "@/types/wordpress";
import { PostCard } from "./post-card";

/** Bài liên quan cùng chuyên mục chính — tăng liên kết nội bộ. */
export async function RelatedPosts({ post }: { post: WpPost }) {
  const posts = await getRelatedPosts(post, 3);
  if (posts.length === 0) return null;
  return (
    <section aria-labelledby="related-title" className="mt-14">
      <h2 id="related-title" className="text-xl font-semibold">
        Bài viết liên quan
      </h2>
      <div className="mt-5 grid gap-6 sm:grid-cols-3">
        {posts.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
      </div>
    </section>
  );
}
