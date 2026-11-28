import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PriceBoardRowActions } from "@/features/admin/components/price-board-actions";
import {
  formatAdjustment,
  formatBoardDates,
  formatBoardSlots,
  formatBoardTargets,
  formatBoardWeekdays,
  SCOPE_LABEL,
  STATE_LABEL,
} from "@/features/admin/price-board";
import type { PriceBoard } from "@/types/admin";

export const metadata: Metadata = { title: "Bảng giá nâng cao" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang bật" },
  { value: "inactive", label: "Đang tắt" },
] as const;

const COLS =
  "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_5rem_7rem_minmax(0,1.3fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Bảng giá nâng cao (Price Board giai đoạn 2 của 365sport): điều chỉnh giá theo khoảng ngày, thứ và độ ưu tiên cho sân
 * chơi, chi nhánh hoặc đối tác. Mỗi sân chơi và mỗi ngày chỉ một bảng thắng (độ ưu tiên cao hơn, rồi phạm vi hẹp hơn), không
 * cộng dồn. Giá được tính lúc báo giá nên bật, tắt hay sửa bảng có hiệu lực ngay với đơn mới.
 */
export default async function PriceBoardsPage({
  searchParams,
}: PageProps<"/admin/court-price-boards">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, presets] = await loadAdmin((api, token) =>
    Promise.all([
      api.priceBoards(token, { status, page, limit: PAGE_SIZE }),
      api.priceBoardPresets(token),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const href = (changes: { status?: string; page?: number }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "all") search.set("status", next.status);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminPriceBoards}?${text}` : routes.adminPriceBoards;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Bảng giá nâng cao</h1>
          <p className="text-sm text-muted-foreground">
            Tăng giảm giá theo ngày lễ, cuối tuần hay giờ vắng. Mỗi sân chơi và mỗi ngày chỉ một
            bảng thắng: độ ưu tiên cao hơn, rồi phạm vi hẹp hơn. Không cộng dồn.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminPriceBoardNew}>
            <Plus aria-hidden />
            Tạo bảng giá
          </Link>
        </Button>
      </section>

      <section className="rounded-3xl bg-background p-5" aria-labelledby="presets-heading">
        <h2 id="presets-heading" className="text-base font-semibold">
          Mẫu có sẵn
        </h2>
        <p className="text-sm text-muted-foreground">
          Chọn một mẫu để điền sẵn; bảng tạo từ mẫu mặc định tắt, kiểm tra rồi bật.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {presets.map((preset) => (
            <li key={preset.code} className="flex flex-col gap-3 rounded-2xl border p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{preset.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{preset.description}</p>
              </div>
              <Button
                asChild
                variant="outline"
                className="h-9 self-start rounded-full px-4 text-sm"
              >
                <Link prefetch={false} href={`${routes.adminPriceBoardNew}?preset=${preset.code}`}>
                  Dùng mẫu
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <ListCard
        label="Danh sách bảng giá nâng cao"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href: href({ status: item.value, page: 1 }),
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={[
            "Tên",
            "Phạm vi",
            "Thời gian",
            "Điều chỉnh",
            "Ưu tiên",
            "Trạng thái",
            "Thao tác",
          ]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {status === "all"
              ? "Chưa có bảng giá nâng cao nào. Dùng một mẫu có sẵn hoặc tạo mới."
              : "Không có bảng giá nào khớp bộ lọc."}
          </EmptyRows>
        ) : (
          list.items.map((board) => <BoardRow key={board.id} board={board} />)
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Trang" className="flex items-center justify-center gap-3">
          <PageLink href={href({ page: page - 1 })} disabled={page <= 1} label="Trang trước">
            <ChevronLeft aria-hidden />
          </PageLink>
          <span className="text-sm text-muted-foreground tabular-nums">
            Trang {page} / {pages}
          </span>
          <PageLink href={href({ page: page + 1 })} disabled={page >= pages} label="Trang sau">
            <ChevronRight aria-hidden />
          </PageLink>
        </nav>
      )}
    </>
  );
}

function BoardRow({ board }: { board: PriceBoard }) {
  const state = STATE_LABEL[board.state];
  return (
    <TableRow cols={COLS}>
      <span className="min-w-0">
        <Link
          prefetch={false}
          href={routes.adminPriceBoard(board.id)}
          className="block truncate text-sm font-medium underline-offset-2 hover:underline"
        >
          {board.name}
        </Link>
        <span className="mt-1 flex items-center gap-2 md:hidden">
          <StatusPill tone={state.tone}>{state.label}</StatusPill>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatAdjustment(board)}
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate text-sm">{SCOPE_LABEL[board.scope]}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {formatBoardTargets(board)}
        </span>
      </span>
      <span className="hidden min-w-0 text-sm md:block">
        <span className="block truncate">{formatBoardDates(board)}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {formatBoardWeekdays(board.weekdays)} · {formatBoardSlots(board.timeslotIds)}
        </span>
      </span>
      <span className="hidden text-sm font-medium tabular-nums md:block">
        {formatAdjustment(board)}
      </span>
      <span className="hidden text-sm tabular-nums md:block">{board.priority}</span>
      <span className="hidden md:block">
        <StatusPill tone={state.tone}>{state.label}</StatusPill>
      </span>
      <PriceBoardRowActions id={board.id} name={board.name} isActive={board.isActive} />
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
