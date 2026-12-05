import type { Metadata } from "next";
import Link from "next/link";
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
  CreateRefundClaim,
  RefundClaimActions,
} from "@/features/admin/components/refund-claim-actions";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Yêu cầu hoàn" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_9rem_8rem_15rem]";
const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "open", label: "Đang mở" },
  { value: "overdue", label: "Quá hạn" },
  { value: "resolved", label: "Đã hoàn" },
  { value: "cancelled", label: "Đã huỷ" },
] as const;
const METHOD: Record<string, string> = {
  transfer: "chuyển khoản",
  cash: "tiền mặt",
  escrow: "trừ ký quỹ",
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Yêu cầu hoàn tiền cho khách mà đối tác phải xử lý trong hạn */
export default async function PartnerRefundClaimsPage({
  searchParams,
}: PageProps<"/admin/partner-refund-claims">) {
  const params = await searchParams;
  const status = FILTERS.find((item) => item.value === one(params.status))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.refundClaims(token, { page, ...(status !== "all" && { status }) }),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (value: string, nextPage = 1) =>
    `${routes.adminPartnerRefundClaims}?status=${value}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Yêu cầu hoàn</h1>
          <p className="text-sm text-muted-foreground">
            Đang mở: {list.open}, quá hạn: {list.overdue}. Đối tác phải hoàn tiền cho khách trong
            hạn; hoàn xong thì ghi nhận tại đây.
          </p>
        </div>
        <CreateRefundClaim />
      </section>

      <ListCard
        label="Yêu cầu hoàn"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Đơn", "Đối tác", "Số tiền", "Trạng thái", "Thao tác"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có yêu cầu nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.orderCode}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.reason}
                  {item.status === "open" && item.dueAt
                    ? ` · hạn ${formatDateTime(item.dueAt)}`
                    : ""}
                  {item.status === "resolved"
                    ? ` · đã hoàn ${formatMoney(item.refundedAmount)} (${METHOD[item.refundMethod ?? ""] ?? ""})`
                    : ""}
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">{item.partnerName}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(item.amount)}
              </span>
              <span className="text-sm">
                <StatusPill
                  tone={
                    item.status === "resolved"
                      ? "good"
                      : item.status === "cancelled"
                        ? "neutral"
                        : item.overdue
                          ? "bad"
                          : "warn"
                  }
                >
                  {item.status === "resolved"
                    ? "Đã hoàn"
                    : item.status === "cancelled"
                      ? "Đã huỷ"
                      : item.overdue
                        ? "Quá hạn"
                        : "Đang mở"}
                </StatusPill>
              </span>
              <span className="md:flex md:justify-end">
                <RefundClaimActions claim={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(status, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(status, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
