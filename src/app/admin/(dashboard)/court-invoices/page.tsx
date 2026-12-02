import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtInvoiceReview } from "@/features/admin/components/court-invoice-review";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Hoá đơn VAT" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_8rem_6rem]";
const STATUSES = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "issued", label: "Đã xuất" },
  { value: "rejected", label: "Đã từ chối" },
  { value: "", label: "Tất cả" },
] as const;
const TONE = { pending: "warn", issued: "good", rejected: "bad" } as const;
const LABEL = { pending: "Chờ duyệt", issued: "Đã xuất", rejected: "Đã từ chối" } as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Yêu cầu hoá đơn VAT của khách (như InvoiceRequest của 365sport): bấm Duyệt để xem thông tin và xuất hoặc từ chối ngay */
export default async function CourtInvoicesPage({
  searchParams,
}: PageProps<"/admin/court-invoices">) {
  const params = await searchParams;
  const asked = one(params.status);
  const status = STATUSES.find((item) => item.value === asked)?.value ?? "pending";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const data = await loadAdmin((api, token) =>
    api.courtInvoices(token, { status: status || undefined, page }),
  );
  const link = (nextStatus: string, nextPage = 1) => {
    const query = new URLSearchParams();
    query.set("status", nextStatus);
    if (nextPage > 1) query.set("page", String(nextPage));
    return `${routes.adminCourtInvoices}?${query}`;
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Hoá đơn VAT</h1>
        <p className="text-sm text-muted-foreground">
          Khách yêu cầu xuất hoá đơn cho đơn đã thanh toán.{" "}
          {data.pending > 0 ? (
            <strong>{data.pending} yêu cầu đang chờ duyệt.</strong>
          ) : (
            "Không có yêu cầu nào đang chờ."
          )}
        </p>
      </section>

      <ListCard
        label="Danh sách yêu cầu hoá đơn"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Đơn", "Công ty", "Mã số thuế", "Trạng thái", ""]} />
        {data.items.length === 0 ? (
          <EmptyRows>Không có yêu cầu hoá đơn nào.</EmptyRows>
        ) : (
          data.items.map((row) => (
            <TableRow key={row.id} cols={COLS}>
              <span className="min-w-0">
                <Link
                  prefetch={false}
                  href={routes.adminCourtBooking(row.bookingId)}
                  className="block truncate text-sm font-medium underline-offset-2 hover:underline"
                >
                  {row.bookingCode}
                </Link>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.buyer} · {formatMoney(row.totalAmount)}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{row.companyName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatDateTime(row.createdAt)}
                </span>
              </span>
              <span className="hidden truncate text-sm tabular-nums md:block">{row.taxCode}</span>
              <span>
                <StatusPill tone={TONE[row.status]}>{LABEL[row.status]}</StatusPill>
              </span>
              <span className="md:text-right">
                <CourtInvoiceReview request={row} />
              </span>
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {data.page}/{pages} · {data.total} yêu cầu
          </span>
          <span className="flex gap-3">
            {data.page > 1 && (
              <Link prefetch={false} href={link(status, data.page - 1)} className="underline">
                Trang trước
              </Link>
            )}
            {data.page < pages && (
              <Link prefetch={false} href={link(status, data.page + 1)} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
