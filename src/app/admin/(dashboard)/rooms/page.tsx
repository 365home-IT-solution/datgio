import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { RoomThumb } from "@/features/admin/components/room-thumb";
import { formatMoney } from "@/features/admin/format";
import { PRICE_UNITS, type RoomSummary } from "@/types/admin";

export const metadata: Metadata = { title: "Phòng" };

const PAGE_SIZE = 20;

const COLS = "md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_9rem_1rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Danh sách phòng theo giao diện mẫu: hàng thẻ trạng thái, thanh lọc, bảng phòng bấm để sửa */
export default async function RoomsPage({ searchParams }: PageProps<"/admin/rooms">) {
  const params = await searchParams;
  const q = one(params.q)?.trim() || undefined;
  const status = one(params.status);
  const branchId = Number(one(params.branch)) || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const activeStatus = status === "active" || status === "hidden" ? status : "";

  const [list, branches, stats] = await loadAdmin((api, token) =>
    Promise.all([
      api.rooms(token, { q, branchId, status: activeStatus || undefined, page, limit: PAGE_SIZE }),
      api.branches(token),
      api.roomStats(token),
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
    return text ? `${routes.adminRooms}?${text}` : routes.adminRooms;
  };
  const filtered = Boolean(q || status || branchId);

  return (
    <>
      <StageStrip
        tiles={[
          {
            label: "Tất cả phòng",
            value: stats.total,
            hint: `${stats.branches} chi nhánh`,
            href: hrefWith({ status: undefined, page: undefined }),
            active: activeStatus === "",
          },
          {
            label: "Đang hiển thị",
            value: stats.active,
            hint: "Khách thấy trên website",
            href: hrefWith({ status: "active", page: undefined }),
            active: activeStatus === "active",
          },
          {
            label: "Đã ẩn",
            value: stats.hidden,
            hint: "Không hiện trên website",
            href: hrefWith({ status: "hidden", page: undefined }),
            active: activeStatus === "hidden",
          },
          { label: "Chưa có giá", value: stats.noPrice, hint: "Khách chưa đặt được" },
          { label: "Chưa gán chi nhánh", value: stats.noBranch, hint: "Cần bổ sung" },
        ]}
      />

      <ListCard
        label="Danh sách phòng"
        toolbar={
          <>
            <form action={routes.adminRooms} role="search" className="relative w-full md:w-72">
              {activeStatus && <input type="hidden" name="status" value={activeStatus} />}
              {branchId && <input type="hidden" name="branch" value={branchId} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm phòng"
                placeholder="Tìm theo tên phòng"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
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
              label="Chi nhánh"
              options={[
                {
                  label: "Tất cả",
                  href: hrefWith({ branch: undefined, page: undefined }),
                  active: !branchId,
                },
                ...branches.map((branch) => ({
                  label: branch.name,
                  href: hrefWith({ branch: String(branch.id), page: undefined }),
                  active: branch.id === branchId,
                })),
              ]}
            />
          </>
        }
      >
        <TableHead cols={COLS} labels={["Phòng", "Chi nhánh", "Giá", "Trạng thái", ""]} />
        {list.items.length === 0 ? (
          <EmptyRows>
            {filtered
              ? "Không có phòng nào khớp bộ lọc. Thử bỏ bớt điều kiện lọc."
              : "Chưa có phòng nào. Thêm phòng đầu tiên bằng nút Thêm phòng ở góc trên."}
          </EmptyRows>
        ) : (
          list.items.map((room) => <RoomRow key={room.id} room={room} />)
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

function RoomRow({ room }: { room: RoomSummary }) {
  const unit =
    room.priceUnit && room.priceUnit in PRICE_UNITS
      ? PRICE_UNITS[room.priceUnit as keyof typeof PRICE_UNITS]
      : room.priceUnit;

  return (
    <TableRow cols={COLS} href={routes.adminRoom(room.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <RoomThumb
          name={room.name}
          color={room.thumbnailColor}
          imageUrl={room.coverUrl}
          size={44}
        />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{room.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {room.roomType?.name ?? "Chưa chọn loại phòng"}
            <span className="md:hidden">
              {" · "}
              {room.branch?.name ?? "Chưa có chi nhánh"}
            </span>
          </span>
        </span>
      </span>
      <span className="hidden truncate text-sm md:block">
        {room.branch?.name ?? <span className="text-muted-foreground">Chưa có chi nhánh</span>}
      </span>
      <span className="hidden md:block">
        <span className="block text-sm tabular-nums">{formatMoney(room.price)}</span>
        {room.price !== null && unit && (
          <span className="block text-xs text-muted-foreground">mỗi {unit}</span>
        )}
      </span>
      <StatusPill tone={room.isActive ? "good" : "neutral"}>
        {room.isActive ? "Đang hiển thị" : "Đã ẩn"}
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
