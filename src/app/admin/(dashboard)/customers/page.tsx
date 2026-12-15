import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CustomerFormDialog } from "@/features/admin/components/customer-actions";
import { CustomerList } from "@/features/admin/components/customer-list";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { EmptyRows, ListCard, StageStrip } from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Khách hàng" };

const PAGE_SIZE = 20;

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang hoạt động" },
  { value: "inactive", label: "Bị khoá" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Danh sách khách hàng (như CustomerResource của 365sport): tìm theo tên hoặc SĐT, lọc theo trạng thái. Bấm một dòng để
 * mở hồ sơ, khoá tài khoản hoặc chặn khách theo sân.
 */
export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const q = one(params.q)?.trim() || undefined;
  const trashed = one(params.trashed) === "only" ? "only" : "without";
  const page = Math.max(1, Number(one(params.page)) || 1);

  const [list, coupons] = await Promise.all([
    loadAdmin((api, token) =>
      api.customerList(token, { status, trashed, q, page, limit: PAGE_SIZE }),
    ),
    loadAdmin((api, token) => api.courtCoupons(token, {})),
  ]);
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const href = (changes: { status?: string; page?: number; trashed?: boolean }) => {
    const next = { status, ...changes };
    const search = new URLSearchParams();
    if (next.status !== "all") search.set("status", next.status);
    if (changes.trashed ?? trashed === "only") search.set("trashed", "only");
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
            href: href({ status: "all", page: 1, trashed: false }),
            active: status === "all" && trashed !== "only",
          },
          {
            label: "Bị khoá",
            value: list.counts.inactive,
            hint: list.counts.inactive > 0 ? "Không đăng nhập được" : "Không có",
            href: href({ status: "inactive", page: 1, trashed: false }),
            active: status === "inactive" && trashed !== "only",
          },
          {
            label: "Đã xoá",
            value: list.counts.deleted,
            hint: list.counts.deleted > 0 ? "Có thể khôi phục" : "Không có",
            href: href({ status: "all", page: 1, trashed: true }),
            active: trashed === "only",
          },
        ]}
      />

      <ListCard
        label="Danh sách khách hàng"
        toolbar={
          <>
            <form action={routes.adminCustomers} role="search" className="relative w-full md:w-72">
              {status !== "all" && <input type="hidden" name="status" value={status} />}
              {trashed === "only" && <input type="hidden" name="trashed" value="only" />}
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
            <CustomerFormDialog
              trigger={
                <Button type="button" className="h-10 rounded-full px-5">
                  Thêm khách
                </Button>
              }
            />
            <FilterPill
              label="Trạng thái"
              options={STATUSES.map((item) => ({
                label: item.label,
                href: href({ status: item.value, page: 1, trashed: false }),
                active: item.value === status && trashed !== "only",
              }))}
            />
          </>
        }
      >
        {list.items.length === 0 ? (
          <EmptyRows>
            {trashed === "only" && !q
              ? "Chưa có khách nào bị xoá."
              : q || status !== "all" || trashed === "only"
                ? "Không có khách nào khớp bộ lọc."
                : "Chưa có khách hàng nào đăng ký."}
          </EmptyRows>
        ) : (
          <CustomerList
            customers={list.items}
            coupons={coupons.items.map((coupon) => ({
              id: coupon.id,
              code: coupon.code,
              name: coupon.name,
            }))}
          />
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
