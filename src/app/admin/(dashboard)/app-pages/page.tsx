import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { AppPageDialog } from "@/features/admin/components/app-page-dialog";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Trang app" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_5rem_7rem_9rem_6rem]";
const BLOCK = { banner: "banner", court_list: "sân", promotion_list: "khuyến mãi" } as const;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Trang app (như AppPageResource của 365Home): ghép các khối banner, danh sách sân, khuyến mãi cho app và website */
export default async function AppPagesPage({ searchParams }: PageProps<"/admin/app-pages">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const q = one(params.q)?.trim() || undefined;
  const [list, options] = await loadAdmin((api, token) =>
    Promise.all([api.appPages(token, { page, q }), api.appPageOptions(token)]),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (target: number) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (target > 1) next.set("page", String(target));
    const text = next.toString();
    return text ? `${routes.adminAppPages}?${text}` : routes.adminAppPages;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Trang app</h1>
          <p className="text-sm text-muted-foreground">
            Ghép các khối banner, danh sách sân và khuyến mãi. Trang <b>home</b> là trang chủ; app
            đọc qua <code>/public/app-pages/&lt;mã&gt;</code>.
          </p>
        </div>
        <AppPageDialog page={null} options={options} />
      </section>
      <ListCard label="Trang app">
        <TableHead
          cols={COLS}
          labels={["Tên trang", "Mã", "Số khối", "Trạng thái", "Cập nhật", ""]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có trang nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.blocks.map((b) => BLOCK[b.type]).join(" · ") || "Chưa có khối"}
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">{item.slug}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.blocks.length}</span>
              <span className="text-sm">
                <StatusPill tone={item.isActive ? "good" : "neutral"}>
                  {item.isActive ? "Đang bật" : "Đã tắt"}
                </StatusPill>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(item.updatedAt)}</span>
              <span className="md:flex md:justify-end">
                <AppPageDialog key={`${item.id}-${item.updatedAt}`} page={item} options={options} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
