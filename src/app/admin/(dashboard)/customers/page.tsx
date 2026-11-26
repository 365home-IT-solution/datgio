import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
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
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { formatPhone } from "@/lib/phone";
import type { AdminCustomer } from "@/types/admin";

export const metadata: Metadata = { title: "Khách hàng" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang hoạt động" },
  { value: "inactive", label: "Bị khoá" },
  { value: "blocked", label: "Bị chặn ở sân" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.6fr)_6rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Danh sách khách hàng (như CustomerResource của 365sport): tìm theo tên hoặc SĐT, lọc theo trạng thái. Bấm một dòng để
 * mở hồ sơ, khoá tài khoản hoặc chặn khách theo sân.
 */
export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const q = one(params.q)?.trim() || undefined;
  const page = Math.max(1, Number(one(params.page)) || 1);

  const list = await loadAdmin((api, token) =>
    api.customerList(token, { status, q, page, limit: PAGE_SIZE }),
  );
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const href = (changes: { status?: string; page?: number }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "all") search.set("status", next.status);
    if (q) search.set("q", q);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    const text = search.toString();
    return text ? `${routes.adminCustomers}?${text}` : routes.adminCustomers;
  };

  return (
    <>
      <StageStrip
        tiles={[
          {
            label: "Tất cả khách",
            value: list.counts.all,
            href: href({ status: "all", page: 1 }),
            active: status === "all",
          },
          {
            label: "Bị khoá",
            value: list.counts.inactive,
            hint: list.counts.inactive > 0 ? "Không đăng nhập được" : "Không có",
            href: href({ status: "inactive", page: 1 }),
            active: status === "inactive",
          },
          {
            label: "Bị chặn ở sân",
            value: list.counts.blocked,
            hint: list.counts.blocked > 0 ? "Không đặt được sân" : "Không có",
            href: href({ status: "blocked", page: 1 }),
            active: status === "blocked",
          },
        ]}
      />

      <ListCard
        label="Danh sách khách hàng"
        toolbar={
          <>
            <form action={routes.adminCustomers} role="search" className="relative w-full md:w-72">
              {status !== "all" && <input type="hidden" name="status" value={status} />}
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                name="q"
                defaultValue={q}
                aria-label="Tìm khách hàng"
                placeholder="Tìm tên hoặc SĐT"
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
          labels={["Khách", "Số đơn", "Tổng chi tiêu", "Tham gia", "Trạng thái"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {q || status !== "all"
              ? "Không có khách nào khớp bộ lọc."
              : "Chưa có khách hàng nào đăng ký."}
          </EmptyRows>
        ) : (
          list.items.map((customer) => <CustomerRow key={customer.id} customer={customer} />)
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

function CustomerRow({ customer }: { customer: AdminCustomer }) {
  const active = customer.status === "active";
  return (
    <TableRow cols={COLS} href={routes.adminCustomer(customer.id)}>
      <span className="flex min-w-0 items-center gap-3">
        <Initial name={customer.name ?? customer.phone} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {customer.name ?? "Chưa có tên"}
          </span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">
            {formatPhone(customer.phone)}
            <span className="md:hidden"> · {customer.bookingCount} đơn</span>
          </span>
        </span>
      </span>
      <span className="hidden text-sm tabular-nums md:block">{customer.bookingCount}</span>
      <span className="hidden text-sm tabular-nums md:block">
        {formatMoney(customer.totalSpending)}
      </span>
      <span className="hidden text-sm text-muted-foreground tabular-nums md:block">
        {formatDateTime(customer.createdAt)}
      </span>
      <span className="flex flex-wrap items-center justify-end gap-1.5 md:justify-start">
        <StatusPill tone={active ? "good" : "bad"}>{active ? "Hoạt động" : "Bị khoá"}</StatusPill>
        {customer.blockedCourtCount > 0 && (
          <StatusPill tone="warn">Chặn {customer.blockedCourtCount} sân</StatusPill>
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
