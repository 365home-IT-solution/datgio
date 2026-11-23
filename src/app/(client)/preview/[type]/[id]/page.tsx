import type { Metadata } from "next";
import { draftMode } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PostArticle, PostArticleSkeleton } from "@/features/blog/components/post-article";
import { getPreviewPost } from "@/services/wordpress/api";

export const metadata: Metadata = {
  title: "Xem trước",
  robots: { index: false, follow: false },
};

/** Xem trước bài nháp WordPress — chỉ hoạt động khi Draft Mode bật qua /api/draft. */
export default function PreviewPage(props: PageProps<"/preview/[type]/[id]">) {
  return (
    <>
      {/* Trang luôn render lúc request → báo cho Next biết là cố ý động (metadata được stream) */}
      <Suspense>
        <RequestTimeMarker />
      </Suspense>
      <Suspense fallback={<PostArticleSkeleton />}>
        <PreviewView params={props.params} />
      </Suspense>
    </>
  );
}

async function RequestTimeMarker() {
  await connection();
  return null;
}

async function PreviewView({ params }: Pick<PageProps<"/preview/[type]/[id]">, "params">) {
  const { isEnabled } = await draftMode();
  if (!isEnabled) notFound();

  const { type, id } = await params;
  if (type !== "posts") notFound();
  const content = await getPreviewPost(Number(id));
  if (!content) notFound();

  return (
    <>
      <div
        role="status"
        className="sticky top-16 z-30 flex items-center justify-center gap-4 bg-warning px-4 py-2 text-sm font-medium text-black"
      >
        Đang xem bản nháp ({content.status})
        <Link href="/api/draft/disable/" prefetch={false} className="underline">
          Thoát xem trước
        </Link>
      </div>
      <PostArticle content={content} />
    </>
  );
}
