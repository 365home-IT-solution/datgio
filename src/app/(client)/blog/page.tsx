import { PostList } from "@/features/blog/components/post-list";
import { PageSchema } from "@/components/seo/page-schema";
import { routes } from "@/constants/routes";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO trang danh sách blog: WordPress → "SEO trang" có đường dẫn "/blog/". */
export function generateMetadata() {
  return pageMetadata(routes.blog, {
    title: "Tin tức",
    description: "Bài viết mới nhất từ datgio.vn.",
  });
}

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <PageSchema path={routes.blog} />
      <h1 className="text-3xl font-bold tracking-tight">Tin tức</h1>
      <div className="mt-8">
        <PostList page={1} />
      </div>
    </div>
  );
}
