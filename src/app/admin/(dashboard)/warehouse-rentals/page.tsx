import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { RentalActions } from "@/features/admin/components/rental-actions";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Thuê dụng cụ" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_5rem_9rem_9rem_7rem_13rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const STATUS = [
  { value: "", label: "Tất cả" },
  { value: "rented", label: "Đang mượn" },
  { value: "returned", label: "Đã trả" },
  { value: "lost", label: "Báo mất" },
] as const;
const TONE = { rented: "warn", returned: "good", lost: "bad" } as const;
const LABEL = { rented: "Đang mượn", returned: "Đã trả", lost: "Báo mất" } as const;

async function Rentals({
  searchParams,
}: Pick<PageProps<"/admin/warehouse-rentals">, "searchParams">) {
  const params = await searchParams;
  const status = STATUS.find((item) => item.value === one(params.status))?.value ?? "";
  const q = (one(params.q) ?? "").slice(0, 100);
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.rentals(token, { status: status || undefined, q: q || undefined, page }),
  );
  const link = (next: { status?: string; page?: number }) => {
    const search = new URLSearchParams();
    const s = next.status ?? status;
    if (s) search.set("status", s);
    if (q) search.set("q", q);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    const text = search.toString();
    return text ? `${routes.adminWarehouseRentals}?${text}` : routes.adminWarehouseRentals;
  };
  const exportParams = new URLSearchParams();
  if (status) exportParams.set("status", status);
  if (q) exportParams.set("q", q);

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Thuê dụng cụ</h1>
          <p className="text-sm text-muted-foreground">
            {list.open} lượt đang mượn. Lượt thuê tự ghi khi đơn có dịch vụ gắn với vật tư trong
            kho, tự trả khi đơn huỷ, trả sân hoặc gỡ dịch vụ.
          </p>
        </div>
        <Button asChild variant="outline" className="h-10 rounded-full px-5 text-sm">
          <a
            href={`/api/admin/warehouse-rentals/export${exportParams.size > 0 ? `?${exportParams}` : ""}`}
            download
          >
            <Download aria-hidden />
            Xuất Excel
          </a>
        </Button>
      </section>

      <ListCard
        label="Thuê dụng cụ"
        toolbar={
          <>
            <FilterPill
              label="Trạng thái"
              options={STATUS.map((item) => ({
                label: item.label,
                href: link({ status: item.value }),
                active: item.value === status,
              }))}
            />
            <form action={routes.adminWarehouseRentals} className="flex items-center gap-2">
              {status && <input type="hidden" name="status" value={status} />}
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Tìm dụng cụ, mã đơn, khách"
                aria-label="Tìm dụng cụ, mã đơn, khách"
                className="h-10 w-64 rounded-full border bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button type="submit" variant="outline" className="h-10 rounded-full px-4 text-sm">
                Tìm
              </Button>
            </form>
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Dụng cụ", "Đơn", "Số lượng", "Mượn lúc", "Trả lúc", "Trạng thái", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có lượt thuê nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.itemName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.courtName}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">#{item.bookingCode ?? "—"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.buyerName}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.quantity}
                {item.unit ? ` ${item.unit}` : ""}
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(item.rentedAt)}</span>
              <span className="hidden text-sm md:block">
                {item.returnedAt ? formatDateTime(item.returnedAt) : "—"}
              </span>
              <span className="text-sm">
                <StatusPill tone={TONE[item.status]}>{LABEL[item.status]}</StatusPill>
              </span>
              <span className="flex justify-end">
                {item.status === "rented" && <RentalActions id={item.id} name={item.itemName} />}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => link({ page: next })}
      />
    </>
  );
}

export default function WarehouseRentalsPage(props: PageProps<"/admin/warehouse-rentals">) {
  return (
    <Suspense>
      <Rentals searchParams={props.searchParams} />
    </Suspense>
  );
}
