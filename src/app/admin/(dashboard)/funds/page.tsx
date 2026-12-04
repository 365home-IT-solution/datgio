import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { loadAdminFund } from "@/features/fund/load";
import { FUND_STATUS } from "@/types/fund";

export const metadata: Metadata = { title: "Quỹ nhóm" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_9rem_9rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Quỹ nhóm do khách tự lập, admin chỉ xem để tra soát khi có khiếu nại (như BookingFundResource của 365sport) */
export default async function FundsAdminPage({ searchParams }: PageProps<"/admin/funds">) {
  const params = await searchParams;
  const search = one(params.search)?.trim() || undefined;
  const raw = one(params.status);
  const status = raw === "collecting" || raw === "closed" ? raw : undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminFund((api, token) =>
    api.adminList(token, { search, status, page }),
  );
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: { status?: string; page?: number }) => {
    const next = new URLSearchParams();
    if (search) next.set("search", search);
    const nextStatus = "status" in target ? target.status : status;
    if (nextStatus) next.set("status", nextStatus);
    if (target.page && target.page > 1) next.set("page", String(target.page));
    const text = next.toString();
    return text ? `${routes.adminFunds}?${text}` : routes.adminFunds;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Quỹ nhóm</h1>
          <p className="text-sm text-muted-foreground">
            Quỹ góp tiền đặt sân do khách tự lập. Tiền chuyển thẳng cho trưởng nhóm, admin chỉ xem
            để tra soát.
          </p>
        </div>
        <form action={routes.adminFunds} className="flex gap-2">
          <input
            name="search"
            defaultValue={search}
            placeholder="Tên quỹ, mã, trưởng nhóm"
            aria-label="Tìm quỹ"
            className="h-11 w-64 rounded-full border bg-background px-4 text-sm"
          />
          {status && <input type="hidden" name="status" value={status} />}
        </form>
      </section>

      <ListCard
        label="Danh sách quỹ"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link({ status: undefined }), active: !status },
              ...Object.entries(FUND_STATUS).map(([value, label]) => ({
                label,
                href: link({ status: value }),
                active: status === value,
              })),
            ]}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Quỹ", "Trưởng nhóm", "Mục tiêu", "Đã góp", "Trạng thái"]}
        />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có quỹ nào.</EmptyRows>
        ) : (
          result.items.map((fund) => (
            <TableRow key={fund.id} cols={COLS} href={routes.adminFund(fund.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={fund.title} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{fund.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    Mã {fund.code}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{fund.leaderName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {fund.leaderPhone}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(fund.targetAmount)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(fund.collectedAmount)} ({fund.progressPercent}%)
              </span>
              <span>
                <StatusPill tone={fund.status === "collecting" ? "good" : "neutral"}>
                  {FUND_STATUS[fund.status]}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link({ page: result.page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link({ page: result.page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
