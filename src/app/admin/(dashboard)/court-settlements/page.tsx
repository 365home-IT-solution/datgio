import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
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
import {
  CommissionRatesButton,
  GenerateSettlementsButton,
  SettlementActions,
} from "@/features/admin/components/settlement-actions";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Đối soát hoa hồng" };

const COLS =
  "md:grid-cols-[7rem_minmax(0,1.2fr)_6rem_minmax(0,1fr)_5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]";
const FILTERS = [
  { value: "pending", label: "Chờ thu" },
  { value: "paid", label: "Đã thu" },
  { value: "all", label: "Tất cả" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** 12 tháng đã kết thúc gần nhất, mới nhất trước (đối soát chỉ lập được cho tháng đã qua) */
function lastMonths() {
  const now = new Date(Date.now() + 7 * 3_600_000);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1 - index, 1));
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    return {
      value: `${date.getUTCFullYear()}-${month}`,
      label: `${month}/${date.getUTCFullYear()}`,
    };
  });
}

/**
 * Đối soát hoa hồng theo tháng giữa nền tảng và đối tác (như PartnerSettlementResource của 365sport): lập bảng từ doanh thu
 * ròng nhân tỉ lệ hợp đồng, điều chỉnh tay và xác nhận đã thu. Đối tác chỉ xem bảng của mình ở khu đối tác.
 */
export default async function CourtSettlementsPage({
  searchParams,
}: PageProps<"/admin/court-settlements">) {
  const params = await searchParams;
  // Danh sách tháng tính theo giờ hiện tại: chỉ tính lúc có request (Cache Components không cho đọc giờ khi prerender)
  await connection();
  const filter = FILTERS.find((item) => item.value === one(params.status))?.value ?? "pending";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const months = lastMonths();
  const month = months.find((item) => item.value === one(params.month))?.value;
  const [list, partners] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtSettlements(token, {
        page,
        ...(filter !== "all" && { status: filter }),
        ...(month && { month }),
      }),
      api.settlementPartners(token),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (status: string, nextMonth: string | undefined, nextPage = 1) => {
    const search = new URLSearchParams({ status });
    if (nextMonth) search.set("month", nextMonth);
    if (nextPage > 1) search.set("page", String(nextPage));
    return `${routes.adminCourtSettlements}?${search}`;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Đối soát hoa hồng</h1>
          <p className="text-sm text-muted-foreground">
            Hoa hồng nền tảng thu của đối tác theo tháng: doanh thu ròng (thực thu trừ hoàn tiền)
            nhân tỉ lệ trong hợp đồng. Còn chờ thu: {formatMoney(list.pendingAmount)}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CommissionRatesButton
            key={partners.map((item) => item.rate).join("|")}
            partners={partners}
          />
          <GenerateSettlementsButton months={months} partners={partners} />
        </div>
      </section>

      <ListCard
        label="Đối soát hoa hồng"
        toolbar={
          <>
            <FilterPill
              label="Trạng thái"
              options={FILTERS.map((item) => ({
                label: item.label,
                href: link(item.value, month),
                active: item.value === filter,
              }))}
            />
            <FilterPill
              label="Tháng"
              options={[
                { label: "Tất cả", href: link(filter, undefined), active: !month },
                ...months.map((item) => ({
                  label: item.label,
                  href: link(filter, item.value),
                  active: item.value === month,
                })),
              ]}
            />
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={[
            "Tháng",
            "Đối tác",
            "Số đơn",
            "Doanh thu ròng",
            "Tỉ lệ",
            "Hoa hồng",
            "Phải thu",
            "Thao tác",
          ]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có bảng đối soát nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="text-sm font-medium tabular-nums">{item.month}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{item.partnerName}</span>
                {item.adjustmentAmount !== 0 && (
                  <span className="block truncate text-xs text-muted-foreground">
                    Điều chỉnh {formatMoney(item.adjustmentAmount)}
                    {item.adjustmentNote ? `: ${item.adjustmentNote}` : ""}
                  </span>
                )}
              </span>
              <span className="hidden text-sm md:block">{item.orderCount}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(item.netRevenue)}
                {item.refunds > 0 && (
                  <span className="block text-xs text-muted-foreground">
                    đã trừ hoàn {formatMoney(item.refunds)}
                  </span>
                )}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{item.commissionRate}%</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(item.commissionAmount)}
              </span>
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(item.amountDue)}
                <span className="mt-1 block">
                  <StatusPill tone={item.status === "paid" ? "good" : "warn"}>
                    {item.status === "paid" ? "Đã thu" : "Chờ thu"}
                  </StatusPill>
                </span>
                {item.paidAt && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {formatDateTime(item.paidAt)}
                  </span>
                )}
              </span>
              <span className="col-span-2 md:col-span-1 md:flex md:justify-end">
                <SettlementActions settlement={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(filter, month, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(filter, month, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
