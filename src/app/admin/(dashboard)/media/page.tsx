import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { ListCard } from "@/features/admin/components/list-ui";
import { MediaFolders } from "@/features/admin/components/media-folders";
import { MediaFoldersProvider } from "@/features/admin/components/media-folders-context";
import { MediaGrid } from "@/features/admin/components/media-grid";
import { MediaUploadZone } from "@/features/admin/components/media-upload-zone";
import { MEDIA_FILTERS } from "@/features/admin/media";

export const metadata: Metadata = { title: "Thư viện ảnh" };

const PAGE_SIZE = 24;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Thư viện ảnh (media_files) duyệt như Google Drive: các thư mục nằm ngay trong thư mục đang mở hiện ở đầu trang,
 * bấm vào để đi vào trong; bên dưới là ảnh (ở gốc: ảnh mới nhất của cả thư viện, trong một thư mục: ảnh nằm
 * ngay thư mục đó). Lọc theo trạng thái (đang dùng, chưa dùng, lỗi, thùng rác) hoặc tìm kiếm thì ẩn khu thư mục
 * và tìm trong cả thư viện. Dữ liệu từ API backend; bộ lọc nằm trên URL.
 */
export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  const params = await searchParams;
  const q = one(params.q)?.trim() || undefined;
  const status = MEDIA_FILTERS.find((filter) => filter.key === one(params.status))?.key ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);

  const folders = await loadAdmin((api, token) => api.mediaFolders(token));
  const current = folders.find((item) => item.path === one(params.folder));
  const folder = current?.path;
  const browsing = status === "all" && !q;
  // Duyệt trong một thư mục: chỉ ảnh nằm ngay thư mục đó. Tìm kiếm hoặc lọc trạng thái: gồm cả thư mục con.
  const list = await loadAdmin((api, token) =>
    api.mediaList(token, {
      q,
      status,
      folder,
      direct: Boolean(folder) && browsing,
      page,
      limit: PAGE_SIZE,
    }),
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
  // Đi vào một thư mục: bỏ lọc trạng thái, tìm kiếm và số trang
  const folderHref = (path: string) => `${routes.adminMedia}?folder=${encodeURIComponent(path)}`;
  const folderHrefs = Object.fromEntries(folders.map((item) => [item.path, folderHref(item.path)]));

  const trail = (folder ? folder.split("/") : []).map((_, index, parts) => {
    const path = parts.slice(0, index + 1).join("/");
    return { path, label: folders.find((item) => item.path === path)?.label ?? parts[index] };
  });
  const statusLabel = MEDIA_FILTERS.find((filter) => filter.key === status)?.label;
  const filtered = Boolean(q || status !== "all");
  const heading = q
    ? `Kết quả tìm "${q}"`
    : status !== "all"
      ? `Ảnh: ${statusLabel}`
      : current
        ? `Ảnh trong ${current.label}`
        : "Ảnh mới nhất";

  return (
    <MediaFoldersProvider folders={folders}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {(trail.length > 0 || filtered) && (
            <nav
              aria-label="Đường dẫn thư mục"
              className="flex flex-wrap items-center gap-1 px-1 text-sm text-muted-foreground"
            >
              <Link
                prefetch={false}
                href={routes.adminMedia}
                className="font-medium text-foreground hover:underline"
              >
                Thư viện ảnh
              </Link>
              {trail.map((crumb, index) => (
                <span key={crumb.path} className="flex items-center gap-1">
                  <ChevronRight aria-hidden className="size-4" />
                  {index === trail.length - 1 && !filtered ? (
                    <span aria-current="page" className="font-semibold text-foreground">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      prefetch={false}
                      href={folderHref(crumb.path)}
                      className="hover:underline"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
              {filtered && (
                <span className="flex items-center gap-1">
                  <ChevronRight aria-hidden className="size-4" />
                  <span aria-current="page" className="font-semibold text-foreground">
                    {q ? `Tìm "${q}"` : statusLabel}
                  </span>
                </span>
              )}
            </nav>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status !== "trash" && <MediaUploadZone defaultFolder={folder} />}
        </div>
      </div>

      {browsing && (
        <MediaFolders folders={folders} hrefs={folderHrefs} currentId={current?.id ?? null} />
      )}

      <ListCard
        label={heading}
        toolbar={
          <>
            <h2 className="min-w-0 flex-1 basis-full truncate text-lg font-semibold tracking-tight md:basis-0">
              {heading}
              <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                {list.total} ảnh
              </span>
            </h2>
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
              label="Trạng thái"
              options={MEDIA_FILTERS.map((filter) => ({
                label: `${filter.label} (${list.stats[filter.key]})`,
                href: hrefWith({
                  status: filter.key === "all" ? undefined : filter.key,
                  page: undefined,
                }),
                active: status === filter.key,
              }))}
            />
          </>
        }
      >
        <MediaGrid
          // Đổi trang hoặc bộ lọc thì bỏ trạng thái đang chọn nhiều ảnh
          key={`${status}|${folder ?? ""}|${q ?? ""}|${page}`}
          items={list.items}
          trash={status === "trash"}
          empty={
            status === "trash"
              ? "Thùng rác trống."
              : filtered
                ? "Không có ảnh nào khớp bộ lọc. Thử bỏ bớt điều kiện lọc."
                : current
                  ? "Thư mục này chưa có ảnh. Bấm “Tải ảnh lên” để thêm ảnh."
                  : "Chưa có ảnh nào. Bấm “Tải ảnh lên” để thêm ảnh đầu tiên."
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
    </MediaFoldersProvider>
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
      <Link prefetch={false} href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
