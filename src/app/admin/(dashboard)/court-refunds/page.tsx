import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtRefundComplete } from "@/features/admin/components/court-booking-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PAYMENT_METHOD } from "@/features/admin/court-booking";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import type { CourtRefund } from "@/types/admin";

export const metadata: Metadata = { title: "Hoàn tiền" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "pending", label: "Chờ hoàn" },
  { value: "done", label: "Đã hoàn" },
  { value: "all", label: "Tất cả" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_8.5rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Hoàn tiền cho khách khi huỷ đơn (như "Hoàn tiền chưa xử lý" của 365sport): các khoản chờ hoàn và đã hoàn. Hoàn tiền
 * thực hiện ngoài hệ thống; nhân viên bấm "Đã hoàn" sau khi chuyển khoản hoặc trả tiền mặt cho khách.
 */
export default async function CourtRefundsPage({
  searchParams,
}: PageProps<"/admin/court-refunds">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "pending";
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const list = await loadAdmin((api, token) =>
    api.courtRefunds(token, { status, q, page, limit: PAGE_SIZE }),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const href = (changes: { status?: string; page?: number }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "pending") search.set("status", next.status);
    if (q) search.set("q", q);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminCourtRefunds}?${text}` : routes.adminCourtRefunds;
  };

  return (
    <>
      <StageStrip
        tiles={[
          {
            label: "Đang chờ hoàn",
            value: list.pendingCount,
            hint:
              list.pendingCount > 0
                ? `Tổng ${formatMoney(list.pendingAmount)}`
                : "Không có khoản nào",
            href: href({ status: "pending", page: 1 }),
            active: status === "pending",
          },
        ]}
      />

      <ListCard
        label="Danh sách hoàn tiền"
        toolbar={
          <>
            <form
              action={routes.adminCourtRefunds}
              role="search"
              className="relative w-full md:w-72"
            >
              {status !== "pending" && <input type="hidden" name="status" value={status} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm khoản hoàn"
                placeholder="Tìm mã đơn, tên khách, SĐT"
                className="h-10 w-full rounded-full border bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
            <FilterPill
              label="Trạng thái"
              options={STATUSES.map((item) => ({
                label: item.label,
                href: href({ status: item.value, page: 1 }),
                active: item.value === status,
              }))}
            />
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Khách", "Đơn · Chi nhánh", "Số tiền hoàn", "Hình thức", "Trạng thái"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {q || status !== "pending"
              ? "Không có khoản hoàn nào khớp bộ lọc."
              : "Không có khoản nào đang chờ hoàn tiền."}
          </EmptyRows>
        ) : (
          list.items.map((refund) => <RefundRow key={refund.id} refund={refund} />)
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

function RefundRow({ refund }: { refund: CourtRefund }) {
  const pending = refund.status === "pending";
  return (
    <TableRow cols={COLS}>
      <span className="flex min-w-0 items-center gap-3">
        <Initial name={refund.buyer.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{refund.buyer.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {refund.buyer.phone}
            <span className="md:hidden"> · {formatMoney(refund.amount)}</span>
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <Link
          prefetch={false}
          href={routes.adminCourtBooking(refund.bookingId)}
          className="block truncate text-sm font-medium underline-offset-4 hover:underline"
        >
          {refund.code}
        </Link>
        <span className="block truncate text-xs text-muted-foreground">
          {refund.court}
          {refund.cancelledAt ? ` · huỷ ${formatDateTime(refund.cancelledAt)}` : ""}
        </span>
      </span>
      <span className="hidden text-sm font-medium tabular-nums md:block">
        {formatMoney(refund.amount)}
      </span>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {refund.method ? (PAYMENT_METHOD[refund.method] ?? refund.method) : "—"}
        {refund.paidAt && <span className="block text-xs">{formatDateTime(refund.paidAt)}</span>}
      </span>
      <span className="flex items-center justify-end gap-2 md:justify-start">
        {pending ? (
          <CourtRefundComplete id={refund.id} amount={refund.amount} />
        ) : (
          <StatusPill tone="good">Đã hoàn</StatusPill>
        )}
      </span>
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
