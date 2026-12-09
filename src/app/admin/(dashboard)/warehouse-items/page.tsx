import { Download, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { formatQty } from "@/features/warehouse/format";
import { loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Vật tư" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_7rem_7rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Vật tư trong kho (như WarehouseItemResource của 365sport): tồn, dự phòng, cảnh báo sắp hết */
export default async function WarehouseItemsPage({
  searchParams,
}: PageProps<"/admin/warehouse-items">) {
  const params = await searchParams;
  const lowStock = one(params.low) === "1";
  const categoryId = Number(one(params.category)) || undefined;
  const [items, summary, options] = await loadWarehouse((api, token) =>
    Promise.all([
      api.items(token, { lowStock: lowStock ? "1" : undefined, categoryId }),
      api.summary(token),
      api.options(token),
    ]),
  );
  const exportParams = new URLSearchParams();
  if (lowStock) exportParams.set("lowStock", "1");
  if (categoryId) exportParams.set("categoryId", String(categoryId));
  const exportQuery = exportParams.toString();
  const link = (next: { low?: boolean; category?: number }) => {
    const search = new URLSearchParams();
    if (next.low) search.set("low", "1");
    if (next.category) search.set("category", String(next.category));
    const text = search.toString();
    return text ? `${routes.adminWarehouseItems}?${text}` : routes.adminWarehouseItems;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Vật tư trong kho</h1>
          <p className="text-sm text-muted-foreground">
            {summary.itemCount} vật tư đang dùng, {summary.lowStockCount} sắp hết, giá trị tồn{" "}
            {formatMoney(summary.stockValue)}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5 text-sm">
            <a
              href={`/api/admin/warehouse-items/export${exportQuery ? `?${exportQuery}` : ""}`}
              download
            >
              <Download aria-hidden />
              Xuất Excel
            </a>
          </Button>
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link prefetch={false} href={routes.adminWarehouseItemNew}>
              <Plus aria-hidden />
              Thêm vật tư
            </Link>
          </Button>
        </div>
      </section>

      <ListCard
        label="Danh sách vật tư"
        toolbar={
          <>
            <FilterPill
              label="Tồn kho"
              options={[
                { label: "Tất cả", href: link({ category: categoryId }), active: !lowStock },
                {
                  label: "Sắp hết",
                  href: link({ low: true, category: categoryId }),
                  active: lowStock,
                },
              ]}
            />
            <FilterPill
              label="Nhóm"
              options={[
                { label: "Tất cả", href: link({ low: lowStock }), active: !categoryId },
                ...options.categories.map((category) => ({
                  label: category.name,
                  href: link({ low: lowStock, category: category.id }),
                  active: category.id === categoryId,
                })),
              ]}
            />
          </>
        }
      >
        <TableHead cols={COLS} labels={["Vật tư", "Nhóm", "Tồn kho", "Dự phòng", "Trạng thái"]} />
        {items.length === 0 ? (
          <EmptyRows>Chưa có vật tư nào khớp bộ lọc.</EmptyRows>
        ) : (
          items.map((item) => (
            <TableRow key={item.id} cols={COLS} href={routes.adminWarehouseItem(item.id)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.sku ? `${item.sku} · ` : ""}
                  {item.branchName ?? "Mọi chi nhánh"}
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">{item.categoryName ?? "-"}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatQty(item.quantity)} {item.unitName}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatQty(item.quantityReserve)}
              </span>
              <span>
                <StatusPill tone={!item.isActive ? "neutral" : item.lowStock ? "warn" : "good"}>
                  {!item.isActive ? "Tắt" : item.lowStock ? "Sắp hết" : "Đủ hàng"}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
