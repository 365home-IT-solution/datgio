import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { PostList, PostListSkeleton } from "@/features/blog/components/post-list";
import { routes } from "@/constants/routes";

// Cache Components yêu cầu ít nhất 1 param; các trang khác render lần đầu rồi cache (ISR)
export function generateStaticParams() {
  return [{ page: "2" }];
}

function parsePage(value: string) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : null;
}

export async function generateMetadata({
  params,
}: PageProps<"/blog/page/[page]">): Promise<Metadata> {
  const page = parsePage((await params).page) ?? 1;
  return {
    title: `Tin tức — trang ${page}`,
    alternates: { canonical: routes.blogPage(page) },
  };
}

export default function BlogPaginatedPage(props: PageProps<"/blog/page/[page]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Tin tức</h1>
      <div className="mt-8">
        <Suspense fallback={<PostListSkeleton />}>
          <PaginatedList params={props.params} />
        </Suspense>
      </div>
    </div>
  );
}

async function PaginatedList({ params }: Pick<PageProps<"/blog/page/[page]">, "params">) {
  const page = parsePage((await params).page);
  if (!page) notFound();
  if (page === 1) permanentRedirect(routes.blog);
  return <PostList page={page} />;
}
