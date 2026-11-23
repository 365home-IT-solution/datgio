import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { ListCard, StageStrip } from "@/features/admin/components/list-ui";
import { MediaGrid } from "@/features/admin/components/media-grid";
import { MediaUploadZone } from "@/features/admin/components/media-upload-zone";
import { MEDIA_FILTERS, MEDIA_FOLDERS } from "@/features/admin/media";

export const metadata: Metadata = { title: "Thư viện ảnh" };

const PAGE_SIZE = 24;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Thư viện ảnh (media_files): thẻ trạng thái, khu tải ảnh, thanh lọc và lưới ảnh bấm để xem chi tiết.
 * Dữ liệu từ API backend `GET /media`; bộ lọc nằm trên URL như trang danh sách phòng.
 */
export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  const params = await searchParams;
  const q = one(params.q)?.trim() || undefined;
  const status = MEDIA_FILTERS.find((filter) => filter.key === one(params.status))?.key ?? "all";
  const folder = MEDIA_FOLDERS.find((item) => item.key === one(params.folder))?.key;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const list = await loadAdmin((api, token) =>
    api.mediaList(token, { q, status, folder, page, limit: PAGE_SIZE }),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const hrefWith = (changes: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...params, ...changes })) {
      const first = one(value);
      if (first && key !== "page") search.set(key, first);
    }
    const target = Number(changes.page);
    if (target > 1) search.set("page", String(target));
    const text = search.toString();
    return text ? `${routes.adminMedia}?${text}` : routes.adminMedia;
  };
  const filtered = Boolean(q || folder || status !== "all");

  return (
    <>
      <StageStrip
        tiles={MEDIA_FILTERS.map((filter) => ({
          label: filter.label,
          value: list.stats[filter.key],
          hint: filter.hint,
          href: hrefWith({
            status: filter.key === "all" ? undefined : filter.key,
            page: undefined,
          }),
          active: status === filter.key,
        }))}
      />

      <MediaUploadZone />

      <ListCard
        label="Danh sách ảnh"
        toolbar={
          <>
            <form action={routes.adminMedia} role="search" className="relative w-full md:w-72">
              {status !== "all" && <input type="hidden" name="status" value={status} />}
              {folder && <input type="hidden" name="folder" value={folder} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm ảnh"
                placeholder="Tìm theo tên, alt, title"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            <FilterPill
              label="Thư mục"
              options={[
                {
                  label: "Tất cả",
                  href: hrefWith({ folder: undefined, page: undefined }),
                  active: !folder,
                },
                ...MEDIA_FOLDERS.map((item) => ({
                  label: item.label,
                  href: hrefWith({ folder: item.key, page: undefined }),
                  active: item.key === folder,
                })),
              ]}
            />
          </>
        }
      >
        <MediaGrid
          items={list.items}
          empty={
            filtered
              ? "Không có ảnh nào khớp bộ lọc. Thử bỏ bớt điều kiện lọc."
              : "Chưa có ảnh nào. Tải ảnh đầu tiên ở khung phía trên."
          }
        />
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Trang" className="flex items-center justify-center gap-3">
          <PageLink
            href={hrefWith({ page: String(page - 1) })}
            disabled={page <= 1}
            label="Trang trước"
          >
            <ChevronLeft aria-hidden />
          </PageLink>
          <span className="text-sm text-muted-foreground tabular-nums">
            Trang {page} / {pages}
          </span>
          <PageLink
            href={hrefWith({ page: String(page + 1) })}
            disabled={page >= pages}
            label="Trang sau"
          >
            <ChevronRight aria-hidden />
          </PageLink>
        </nav>
      )}
    </>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <Button
        variant="outline"
        size="icon"
        disabled
        aria-label={label}
        className="size-10 rounded-full"
      >
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
