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
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Giao dịch" };

const COLS = "md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_8rem_8rem_minmax(0,1.2fr)]";
const KINDS = [
  { value: "", label: "Thu và hoàn" },
  { value: "payment", label: "Thu tiền" },
  { value: "refund", label: "Hoàn tiền" },
] as const;
const STATUSES = [
  { value: "", label: "Mọi trạng thái" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "failed", label: "Thất bại" },
] as const;
const METHOD: Record<string, string> = { cash: "Tiền mặt", bank_transfer: "Chuyển khoản" };
const STATUS_TONE = { paid: "good", pending: "warn", failed: "bad" } as const;
const STATUS_LABEL = { paid: "Đã thanh toán", pending: "Chờ xử lý", failed: "Thất bại" } as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Giao dịch thanh toán và hoàn tiền của mọi đơn đặt sân: tiền mặt, chuyển khoản (kể cả Pay2S tự ghi nhận) */
export default async function CourtPaymentsPage({
  searchParams,
}: PageProps<"/admin/court-payments">) {
  const params = await searchParams;
  const kind = KINDS.find((item) => item.value === one(params.kind))?.value ?? "";
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const data = await loadAdmin((api, token) =>
    api.courtPayments(token, { kind: kind || undefined, status: status || undefined, page }),
  );
  const link = (next: { kind?: string; status?: string; page?: number }) => {
    const query = new URLSearchParams();
    const k = next.kind ?? kind;
    const s = next.status ?? status;
    if (k) query.set("kind", k);
    if (s) query.set("status", s);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `${routes.adminCourtPayments}?${text}` : routes.adminCourtPayments;
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Giao dịch</h1>
        <p className="text-sm text-muted-foreground">
          Mọi khoản thu và hoàn tiền của đơn đặt sân. Tổng đã thanh toán theo bộ lọc:{" "}
          <strong className="tabular-nums">{formatMoney(data.paidTotal)}</strong>.
        </p>
      </section>

      <ListCard
        label="Danh sách giao dịch"
        toolbar={
          <div className="flex flex-wrap gap-2">
            <FilterPill
              label="Loại"
              options={KINDS.map((item) => ({
                label: item.label,
                href: link({ kind: item.value, page: 1 }),
                active: item.value === kind,
              }))}
            />
            <FilterPill
              label="Trạng thái"
              options={STATUSES.map((item) => ({
                label: item.label,
                href: link({ status: item.value, page: 1 }),
                active: item.value === status,
              }))}
            />
          </div>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Đơn", "Sân", "Số tiền", "Trạng thái", "Thời gian và ghi chú"]}
        />
        {data.items.length === 0 ? (
          <EmptyRows>Chưa có giao dịch nào khớp bộ lọc.</EmptyRows>
        ) : (
          data.items.map((row) => (
            <TableRow key={row.id} cols={COLS} href={routes.adminCourtBooking(row.bookingId)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.bookingCode}</span>
                <span className="block truncate text-xs text-muted-foreground">{row.buyer}</span>
              </span>
              <span className="hidden truncate text-sm md:block">{row.court}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {row.kind === "refund" ? "- " : ""}
                {formatMoney(row.amount)}
                <span className="block text-xs text-muted-foreground">
                  {row.kind === "refund" ? "Hoàn tiền" : (METHOD[row.method ?? ""] ?? "Thu tiền")}
                </span>
              </span>
              <span className="md:block">
                <StatusPill tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</StatusPill>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-xs text-muted-foreground">
                  {formatDateTime(row.paidAt ?? row.createdAt)}
                </span>
                <span className="block truncate text-xs">{row.note ?? row.providerRef ?? ""}</span>
              </span>
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {data.page}/{pages} · {data.total} giao dịch
          </span>
          <span className="flex gap-3">
            {data.page > 1 && (
              <Link prefetch={false} href={link({ page: data.page - 1 })} className="underline">
                Trang trước
              </Link>
            )}
            {data.page < pages && (
              <Link prefetch={false} href={link({ page: data.page + 1 })} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
