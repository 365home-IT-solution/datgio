import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { RoomThumb } from "@/features/admin/components/room-thumb";
import { formatMoney } from "@/features/admin/format";
import { requireAdmin } from "@/features/auth/session";
import type { CourtSummary } from "@/types/admin";

export const metadata: Metadata = { title: "Sân thể thao" };

const PAGE_SIZE = 20;

const COLS = "md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_9rem_1rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Danh sách sân thể thao: hàng thẻ trạng thái, thanh lọc, bảng sân bấm để sửa */
export default async function CourtsPage({ searchParams }: PageProps<"/admin/courts">) {
  // Đối tác quản lý sân của mình ở khu đối tác; form admin lưu và tải ảnh chỉ dành cho admin
  if ((await requireAdmin()).kind === "partner") redirect(routes.partnerCourts);
  const params = await searchParams;
  const q = one(params.q)?.trim() || undefined;
  const status = one(params.status);
  const categoryId = Number(one(params.category)) || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const partnerParam = one(params.partner);
  const partnerId = z.string().uuid().safeParse(partnerParam).success ? partnerParam : undefined;
  const partnerName = one(params.partnerName)?.slice(0, 100);
  const activeStatus = status === "active" || status === "hidden" ? status : "";

  const [list, all, categories] = await loadAdmin((api, token) =>
    Promise.all([
      api.courts(token, {
        q,
        categoryId,
        partnerId,
        status: activeStatus || undefined,
        page,
        limit: PAGE_SIZE,
      }),
      // Số liệu chung (không theo bộ lọc) cho hàng thẻ trạng thái
      api.courts(token, { limit: 1 }),
      api.sportCategories(token),
    ]),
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
    return text ? `${routes.adminCourts}?${text}` : routes.adminCourts;
  };
  const filtered = Boolean(q || status || categoryId || partnerId);

  return (
    <>
      <StageStrip
        tiles={[
          {
            label: "Tất cả sân",
            value: all.total,
            hint: `${categories.length} danh mục`,
            href: hrefWith({ status: undefined, page: undefined }),
            active: activeStatus === "",
          },
          {
            label: "Đang hiển thị",
            value: all.active,
            hint: "Khách thấy trên website",
            href: hrefWith({ status: "active", page: undefined }),
            active: activeStatus === "active",
          },
          {
            label: "Đã ẩn",
            value: all.total - all.active,
            hint: "Không hiện trên website",
            href: hrefWith({ status: "hidden", page: undefined }),
            active: activeStatus === "hidden",
          },
        ]}
      />

      <ListCard
        label="Danh sách sân thể thao"
        toolbar={
          <>
            <form action={routes.adminCourts} role="search" className="relative w-full md:w-72">
              {activeStatus && <input type="hidden" name="status" value={activeStatus} />}
              {categoryId && <input type="hidden" name="category" value={categoryId} />}
              {partnerId && <input type="hidden" name="partner" value={partnerId} />}
              {partnerId && partnerName && (
                <input type="hidden" name="partnerName" value={partnerName} />
              )}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm sân"
                placeholder="Tìm theo tên sân"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            {partnerId && (
              <Link
                prefetch={false}
                href={hrefWith({ partner: undefined, partnerName: undefined, page: undefined })}
                className="inline-flex h-10 items-center gap-2 rounded-full border bg-background px-4 text-sm"
                aria-label="Bỏ lọc theo đối tác"
              >
                Đối tác: <span className="font-medium">{partnerName ?? "đã chọn"}</span>
                <span aria-hidden className="text-muted-foreground">
                  ✕
                </span>
              </Link>
            )}
            <FilterPill
              label="Trạng thái"
              options={[
                {
                  label: "Tất cả",
                  href: hrefWith({ status: undefined, page: undefined }),
                  active: activeStatus === "",
                },
                {
                  label: "Đang hiển thị",
                  href: hrefWith({ status: "active", page: undefined }),
                  active: activeStatus === "active",
                },
                {
                  label: "Đã ẩn",
                  href: hrefWith({ status: "hidden", page: undefined }),
                  active: activeStatus === "hidden",
                },
              ]}
            />
            <FilterPill
              label="Danh mục"
              options={[
                {
                  label: "Tất cả",
                  href: hrefWith({ category: undefined, page: undefined }),
                  active: !categoryId,
                },
                ...categories.map((category) => ({
                  label: category.name,
                  href: hrefWith({ category: String(category.id), page: undefined }),
                  active: category.id === categoryId,
                })),
              ]}
            />
          </>
        }
      >
        <TableHead cols={COLS} labels={["Sân", "Danh mục", "Sân chơi và giá", "Trạng thái", ""]} />
        {list.items.length === 0 ? (
          <EmptyRows>
            {filtered
              ? "Không có sân nào khớp bộ lọc. Thử bỏ bớt điều kiện lọc."
              : "Chưa có sân nào. Thêm sân đầu tiên bằng nút Thêm sân ở góc trên."}
          </EmptyRows>
        ) : (
          list.items.map((court) => <CourtRow key={court.id} court={court} />)
        )}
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

function CourtRow({ court }: { court: CourtSummary }) {
  return (
    <TableRow cols={COLS} href={routes.adminCourt(court.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <RoomThumb name={court.name} color={null} imageUrl={court.coverUrl} size={44} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{court.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[court.wardName, court.provinceName].filter(Boolean).join(", ") || "Chưa có địa chỉ"}
          </span>
        </span>
      </span>
      <span className="hidden truncate text-sm md:block">{court.category.name}</span>
      <span className="hidden md:block">
        <span className="block text-sm tabular-nums">
          {court.priceFrom === null ? "Chưa có giá" : `Từ ${formatMoney(court.priceFrom)}`}
        </span>
        <span className="block text-xs text-muted-foreground">{court.unitCount} sân chơi</span>
      </span>
      <StatusPill tone={court.isActive ? "good" : "neutral"}>
        {court.isActive ? "Đang hiển thị" : "Đã ẩn"}
      </StatusPill>
      <ChevronRight aria-hidden className="hidden size-4 text-muted-foreground md:block" />
    </TableRow>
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
