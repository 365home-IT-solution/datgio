import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { EscrowDialog } from "@/features/admin/components/escrow-dialog";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Ký quỹ đối tác" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_9rem_8rem]";
const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "below", label: "Thiếu quỹ" },
  { value: "suspended", label: "Tạm ngưng" },
  { value: "terminated", label: "Đã chấm dứt" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Ký quỹ của đối tác: số dư, mức tối thiểu, khoản trừ và khiếu nại */
export default async function PartnerEscrowPage({
  searchParams,
}: PageProps<"/admin/partner-escrow">) {
  const params = await searchParams;
  const state = FILTERS.find((item) => item.value === one(params.state))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.escrowOverview(token, { page, ...(state !== "all" && { state }) }),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (value: string, nextPage = 1) =>
    `${routes.adminPartnerEscrow}?state=${value}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Ký quỹ đối tác</h1>
          <p className="text-sm text-muted-foreground">
            Tổng số dư ký quỹ: {formatMoney(list.totalBalance)}. Đặt mức tối thiểu, ghi nhận nạp,
            lập khoản trừ và xử lý khiếu nại.
          </p>
        </div>
      </section>

      <ListCard
        label="Ký quỹ đối tác"
        toolbar={
          <FilterPill
            label="Tình trạng"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === state,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Đối tác", "Số dư", "Mức tối thiểu", "Tình trạng", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có đối tác nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(item.balance)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.minAmount === null ? "Chưa đặt" : formatMoney(item.minAmount)}
              </span>
              <span className="text-sm">
                <StatusPill
                  tone={
                    item.terminatedAt
                      ? "neutral"
                      : item.suspendedAt || item.shortfall > 0
                        ? "bad"
                        : "good"
                  }
                >
                  {item.terminatedAt
                    ? "Chấm dứt"
                    : item.suspendedAt
                      ? "Tạm ngưng"
                      : item.shortfall > 0
                        ? "Thiếu quỹ"
                        : "Đủ quỹ"}
                </StatusPill>
              </span>
              <span className="md:flex md:justify-end">
                <EscrowDialog key={`${item.id}-${item.balance}`} partner={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(state, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(state, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
