import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CommentActions } from "@/features/admin/components/comment-actions";
import { EmptyRows, StatusPill } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { CommentRow, Paged } from "@/features/admin/insight-types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bình luận" };

const FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "visible", label: "Đang hiện" },
  { value: "hidden", label: "Đã ẩn" },
] as const;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Comments({ searchParams }: Pick<PageProps<"/admin/comments">, "searchParams">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.filter))?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<CommentRow>>(token, "comments", { page, filter: filter || undefined }),
  );
  const link = (next: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (next) query.set("filter", next);
    if (nextPage > 1) query.set("page", String(nextPage));
    const text = query.toString();
    return text ? `${routes.adminComments}?${text}` : routes.adminComments;
  };

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Bình luận</h1>
          <p className="text-sm text-muted-foreground">
            Bình luận của khách trên bài viết và trang. Ẩn bình luận vi phạm, ghim bình luận hay lên
            đầu và trả lời công khai.
          </p>
        </div>
        <nav aria-label="Lọc" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <Link
              key={item.value}
              prefetch={false}
              href={link(item.value)}
              aria-current={item.value === filter ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm",
                item.value === filter ? "bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </section>
      {list.items.length === 0 ? (
        <section className="rounded-3xl bg-background">
          <EmptyRows>Chưa có bình luận nào.</EmptyRows>
        </section>
      ) : (
        list.items.map((item) => (
          <section key={item.id} className="flex flex-col gap-3 rounded-3xl bg-background p-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <strong>{item.name ?? "Ẩn danh"}</strong>
              <span className="text-muted-foreground">
                {item.target}
                {item.createdAt ? ` · ${formatDateTime(item.createdAt)}` : ""}
              </span>
              {item.isPinned && <StatusPill tone="good">Đã ghim</StatusPill>}
              {!item.isVisible && <StatusPill tone="warn">Đã ẩn</StatusPill>}
            </div>
            <p className="text-sm whitespace-pre-line">{item.text}</p>
            <CommentActions
              key={`${item.id}-${item.isVisible}-${item.isPinned}-${item.replies.length}`}
              comment={item}
            />
          </section>
        ))
      )}
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => link(filter, next)}
      />
    </>
  );
}

export default function CommentsPage(props: PageProps<"/admin/comments">) {
  return (
    <Suspense>
      <Comments searchParams={props.searchParams} />
    </Suspense>
  );
}
