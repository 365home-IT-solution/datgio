import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  type PillTone,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PackageOrderActions } from "@/features/admin/components/package-order-actions";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Đơn mua gói" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_7rem_8rem_minmax(0,1.6fr)]";
const FILTERS = [
  { value: "pending", label: "Chờ thanh toán" },
  { value: "proof", label: "Biên lai chờ duyệt" },
  { value: "paid", label: "Đã kích hoạt" },
  { value: "expired", label: "Hết hạn" },
  { value: "cancelled", label: "Đã huỷ" },
  { value: "all", label: "Tất cả" },
] as const;
const STATUS: Record<string, { label: string; tone: PillTone }> = {
  pending: { label: "Chờ thanh toán", tone: "warn" },
  paid: { label: "Đã kích hoạt", tone: "good" },
  expired: { label: "Hết hạn", tone: "neutral" },
  cancelled: { label: "Đã huỷ", tone: "bad" },
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Đơn khách tự mua gói nhiều buổi bằng QR (như đơn `package_purchase` của 365sport): tiền về đúng số tiền thì gói tự kích
 * hoạt; còn lại admin xem biên lai và xác nhận đã nhận tiền, hoặc từ chối để khách tải lại.
 */
export default async function CourtPackageOrdersPage({
  searchParams,
}: PageProps<"/admin/court-package-orders">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.status))?.value ?? "pending";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const orders = await loadAdmin((api, token) =>
    api.courtPackageOrders(token, {
      page,
      ...(filter === "proof" ? { status: "pending", proof: "pending" } : { status: filter }),
    }),
  );
  const pages = Math.max(1, Math.ceil(orders.total / orders.limit));
  const link = (value: string, nextPage = 1) =>
    `${routes.adminCourtPackageOrders}?status=${value}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Đơn mua gói</h1>
        <p className="text-sm text-muted-foreground">
          Khách tự mua gói bằng QR. Tiền về đúng số tiền thì gói tự kích hoạt; biên lai và các
          trường hợp lệch số tiền thì xác nhận tay ở đây.
        </p>
      </section>

      <ListCard
        label="Đơn mua gói"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Khách", "Gói", "Số tiền", "Trạng thái", "Thao tác"]} />
        {orders.items.length === 0 ? (
          <EmptyRows>Chưa có đơn nào khớp bộ lọc.</EmptyRows>
        ) : (
          orders.items.map((order) => {
            const status = STATUS[order.status] ?? STATUS.pending;
            return (
              <TableRow key={order.id} cols={COLS}>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{order.buyerName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {order.buyerPhone} · {order.code}
                  </span>
                </span>
                <span className="hidden min-w-0 md:block">
                  <span className="block truncate text-sm">{order.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {order.courtName} · {order.sessionsCount} buổi ·{" "}
                    {formatDateTime(order.createdAt)}
                  </span>
                </span>
                <span className="hidden text-sm tabular-nums md:block">
                  {formatMoney(order.amount)}
                </span>
                <span className="flex flex-col items-start gap-1">
                  <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  {order.bankTransferStatus === "pending" && (
                    <span className="text-xs text-muted-foreground">Có biên lai chờ duyệt</span>
                  )}
                </span>
                <span className="col-span-2 md:col-span-1 md:flex md:justify-end">
                  <PackageOrderActions order={order} />
                </span>
              </TableRow>
            );
          })
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(filter, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(filter, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
