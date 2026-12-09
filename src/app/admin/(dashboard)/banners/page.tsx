import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { BannerDialog } from "@/features/admin/components/banner-dialog";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Banner" };

const COLS = "md:grid-cols-[7rem_minmax(0,1.4fr)_minmax(0,1fr)_5rem_7rem_6rem]";
const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "1", label: "Đang hiển thị" },
  { value: "0", label: "Đã tắt" },
] as const;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Banner của app và website (như BannerResource của 365sport) */
export default async function BannersPage({ searchParams }: PageProps<"/admin/banners">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.active))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const q = one(params.q)?.trim() || undefined;
  const list = await loadAdmin((api, token) =>
    api.banners(token, { page, q, ...(filter !== "all" && { active: filter }) }),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (active: string, nextPage = 1) => {
    const next = new URLSearchParams({ active });
    if (q) next.set("q", q);
    if (nextPage > 1) next.set("page", String(nextPage));
    return `${routes.adminBanners}?${next}`;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Banner</h1>
          <p className="text-sm text-muted-foreground">
            Banner hiện ở trang chủ app và website, theo thứ tự hiển thị. Tổng: {list.total}.
          </p>
        </div>
        <BannerDialog banner={null} />
      </section>
      <ListCard
        label="Banner"
        toolbar={
          <FilterPill
            label="Hiển thị"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Ảnh", "Tiêu đề", "Đường dẫn", "Thứ tự", "Trạng thái", ""]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có banner nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span>
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ trong bảng quản trị
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="h-12 w-24 rounded-lg border object-cover"
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">Không có ảnh</span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {item.title ?? "Không tiêu đề"}
                </span>
                {item.description && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.description}
                  </span>
                )}
              </span>
              <span className="hidden min-w-0 truncate text-sm text-muted-foreground md:block">
                {item.url ?? "—"}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{item.sortOrder}</span>
              <span className="text-sm">
                <StatusPill tone={item.isActive ? "good" : "neutral"}>
                  {item.isActive ? "Hiển thị" : "Đã tắt"}
                </StatusPill>
              </span>
              <span className="md:flex md:justify-end">
                <BannerDialog key={`${item.id}-${item.sortOrder}-${item.imageId}`} banner={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(filter, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(filter, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
