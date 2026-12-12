import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { schemaHasBreadcrumb } from "@/features/blog/components/breadcrumbs";
import { PostArticle, PostArticleSkeleton } from "@/features/blog/components/post-article";
import { PostComments } from "@/features/blog/components/post-comments";
import { RelatedPosts } from "@/features/blog/components/related-posts";
import { getAccount } from "@/features/auth/session";
import { JsonLd } from "@/components/seo/json-ld";
import { routes } from "@/constants/routes";
import { getAllPostPaths, getPostBySlug } from "@/services/wordpress/api";
import { articleSchema } from "@/services/wordpress/format";
import { redirectIfMoved } from "@/services/wordpress/redirects";
import { contentFallback, getSeoForContent, toMetadata } from "@/services/wordpress/seo";

/** Prerender 50 bài mới nhất lúc build; bài khác render lần đầu truy cập rồi được cache. */
export async function generateStaticParams() {
  const posts = (await getAllPostPaths()).filter((post) => !post.noindex);
  // Cache Components yêu cầu >= 1 param; placeholder sẽ trả 404
  return posts.length > 0
    ? posts.slice(0, 50).map((post) => ({ slug: post.slug }))
    : [{ slug: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return { title: "Không tìm thấy bài viết", robots: { index: false } };

  const seo = await getSeoForContent(post, routes.post(slug));
  return toMetadata(seo, contentFallback(post, routes.post(slug)));
}

export default function PostPage(props: PageProps<"/blog/[slug]">) {
  return (
    <Suspense fallback={<PostArticleSkeleton />}>
      <PostView params={props.params} />
    </Suspense>
  );
}

/** Tên gợi ý sẵn trong ô bình luận cho khách đã đăng nhập */
async function commenterName() {
  const account = await getAccount().catch(() => null);
  return account?.kind === "customer" ? (account.fullName ?? "") : "";
}

async function PostView({ params }: Pick<PageProps<"/blog/[slug]">, "params">) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) {
    // Slug cũ / redirect khai báo trong WordPress
    await redirectIfMoved(routes.post(slug));
    notFound();
  }

  const seo = await getSeoForContent(post, routes.post(slug));
  const schema = seo?.schema ?? articleSchema(post, routes.post(slug));

  return (
    <>
      <JsonLd data={schema} />
      <PostArticle content={post} breadcrumbSchema={!schemaHasBreadcrumb(schema)} />
      <PostComments slug={slug} defaultName={await commenterName()} />
      <div className="mx-auto max-w-6xl px-4 pb-16">
        <RelatedPosts post={post} />
      </div>
    </>
  );
}
