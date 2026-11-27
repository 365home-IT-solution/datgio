import { ChevronLeft, ChevronRight } from "lucide-react";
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
import { formatDateTime } from "@/features/admin/format";
import type { PriceLogSource } from "@/types/admin";

export const metadata: Metadata = { title: "Nhật ký đổi giá" };

const PAGE_SIZE = 20;

const SOURCES: { value: "all" | PriceLogSource; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "manual", label: "Sửa tay" },
  { value: "template", label: "Áp mẫu giá" },
  { value: "board", label: "Bảng giá nâng cao" },
];

const SOURCE_LABEL: Record<PriceLogSource, string> = {
  manual: "Sửa tay",
  template: "Áp mẫu giá",
  board: "Bảng giá nâng cao",
};

const COLS = "md:grid-cols-[9rem_minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,0.9fr)_8rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Nhật ký đổi giá (price_board_price_logs của 365sport): mỗi lần bảng giá của một sân đổi thật sự (sửa tay, áp mẫu giá) và
 * mỗi lần bảng giá nâng cao được tạo, sửa, bật tắt hay xoá.
 */
export default async function PriceLogsPage({
  searchParams,
}: PageProps<"/admin/court-price-logs">) {
  const params = await searchParams;
  const source = SOURCES.find((item) => item.value === one(params.source))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.priceLogs(token, {
      source: source === "all" ? undefined : source,
      page,
      limit: PAGE_SIZE,
    }),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const href = (changes: { source?: string; page?: number }) => {
    const next = { source, ...changes };
    const search = new URLSearchParams();
    if (next.source !== "all") search.set("source", next.source);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminPriceLogs}?${text}` : routes.adminPriceLogs;
  };

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Nhật ký đổi giá</h1>
        <p className="text-sm text-muted-foreground">
          Mỗi lần bảng giá của sân đổi (sửa tay, áp mẫu giá) hoặc bảng giá nâng cao thay đổi.
        </p>
      </section>

      <ListCard
        label="Nhật ký đổi giá"
        toolbar={
          <FilterPill
            label="Nguồn"
            options={SOURCES.map((item) => ({
              label: item.label,
              href: href({ source: item.value, page: 1 }),
              active: item.value === source,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Thời gian", "Sân", "Nội dung", "Nguồn", "Người đổi"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có thay đổi giá nào.</EmptyRows>
        ) : (
          list.items.map((log) => (
            <TableRow key={log.id} cols={COLS}>
              <span className="text-sm tabular-nums">{formatDateTime(log.createdAt)}</span>
              <span className="min-w-0 truncate text-sm">
                {log.courtName ? (
                  <>
                    {log.courtName}
                    {log.unitName ? ` · ${log.unitName}` : " · bảng giá chung"}
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    {log.boardId ? `Bảng giá nâng cao #${log.boardId}` : "-"}
                  </span>
                )}
              </span>
              <span className="min-w-0 text-sm">{log.note ?? "-"}</span>
              <span className="hidden md:block">
                <StatusPill tone={log.source === "board" ? "warn" : "neutral"}>
                  {SOURCE_LABEL[log.source]}
                </StatusPill>
              </span>
              <span className="hidden text-sm text-muted-foreground md:block">
                {log.changedBy ? "Quản trị viên" : "Hệ thống"}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Trang" className="flex items-center justify-center gap-3">
          {page > 1 ? (
            <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
              <Link prefetch={false} href={href({ page: page - 1 })} aria-label="Trang trước">
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
          ) : (
            <Button
              variant="outline"
              size="icon"
              disabled
              aria-label="Trang trước"
              className="size-10 rounded-full"
            >
              <ChevronLeft aria-hidden />
            </Button>
          )}
          <span className="text-sm text-muted-foreground tabular-nums">
            Trang {page} / {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline" size="icon" className="size-10 rounded-full">
              <Link prefetch={false} href={href({ page: page + 1 })} aria-label="Trang sau">
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <Button
              variant="outline"
              size="icon"
              disabled
              aria-label="Trang sau"
              className="size-10 rounded-full"
            >
              <ChevronRight aria-hidden />
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
