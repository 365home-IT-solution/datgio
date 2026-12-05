import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import {
  AppNoticeDelete,
  AppNoticeDialog,
} from "@/features/app-notice/components/app-notice-dialog";
import { loadAdminAppNotice } from "@/features/app-notice/load";

export const metadata: Metadata = { title: "Thông báo vào app" };

const COLS = "md:grid-cols-[4rem_minmax(0,1.6fr)_minmax(0,1.2fr)_6rem_10rem_12rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Thông báo nội dung vào ứng dụng của khách (như AskUserResource của 365sport) */
export default async function AppNoticesPage({ searchParams }: PageProps<"/admin/app-notices">) {
  const params = await searchParams;
  const q = one(params.q)?.trim() || undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminAppNotice((api, token) => api.list(token, { q, page }));
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: number) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (target > 1) next.set("page", String(target));
    const text = next.toString();
    return text ? `${routes.adminAppNotices}?${text}` : routes.adminAppNotices;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Thông báo vào app</h1>
          <p className="text-sm text-muted-foreground">
            Nội dung hiện trong ứng dụng của khách: tiêu đề và danh sách mục có ảnh. Ứng dụng đọc
            theo mã thông báo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action={routes.adminAppNotices}>
            <input
              name="q"
              defaultValue={q}
              placeholder="Tìm theo tiêu đề"
              aria-label="Tìm thông báo"
              className="h-10 w-56 rounded-full border bg-background px-4 text-sm"
            />
          </form>
          <AppNoticeDialog notice={null} />
        </div>
      </section>

      <ListCard label="Danh sách thông báo">
        <TableHead
          cols={COLS}
          labels={["Mã", "Tiêu đề chính", "Tiêu đề phụ", "Số mục", "Cập nhật", ""]}
        />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có thông báo nào.</EmptyRows>
        ) : (
          result.items.map((notice) => (
            <TableRow key={notice.id} cols={COLS}>
              <span className="text-sm tabular-nums">{notice.id}</span>
              <span className="min-w-0 truncate text-sm font-medium">{notice.title}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">{notice.description}</span>
              <span className="hidden text-sm md:block">{notice.items.length} mục</span>
              <span className="hidden text-sm md:block">
                {notice.updatedAt ? formatDateTime(notice.updatedAt) : ""}
              </span>
              <span className="flex items-center justify-end gap-2">
                <AppNoticeDialog key={`${notice.id}-${notice.updatedAt}`} notice={notice} />
                <AppNoticeDelete notice={notice} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link(result.page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link(result.page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
