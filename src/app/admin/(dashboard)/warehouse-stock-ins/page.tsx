import { Download, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Phiếu nhập kho" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_8rem_minmax(0,1fr)]";

/** Phiếu nhập kho (như WarehouseStockInResource của 365sport) */
export default async function WarehouseStockInsPage() {
  const rows = await loadWarehouse((api, token) => api.stockIns(token));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Phiếu nhập kho</h1>
          <p className="text-sm text-muted-foreground">
            Lập phiếu là cộng tồn kho. Ngày nhập luôn là lúc lưu phiếu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5 text-sm">
            <a href="/api/admin/warehouse-stock-ins/export" download>
              <Download aria-hidden />
              Xuất Excel
            </a>
          </Button>
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link prefetch={false} href={routes.adminWarehouseStockInNew}>
              <Plus aria-hidden />
              Lập phiếu nhập
            </Link>
          </Button>
        </div>
      </section>
      <ListCard label="Danh sách phiếu nhập">
        <TableHead
          cols={COLS}
          labels={["Mã phiếu", "Ngày nhập", "Số dòng", "Tổng tiền", "Người lập"]}
        />
        {rows.length === 0 ? (
          <EmptyRows>Chưa có phiếu nhập nào.</EmptyRows>
        ) : (
          rows.map((row) => (
            <TableRow key={row.id} cols={COLS} href={routes.adminWarehouseStockIn(row.id)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.code}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.branchName ?? "Mọi chi nhánh"}
                </span>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(row.receivedAt)}</span>
              <span className="hidden text-sm tabular-nums md:block">{row.itemCount}</span>
              <span className="text-right text-sm tabular-nums md:text-left">
                {formatMoney(row.totalAmount)}
              </span>
              <span className="hidden truncate text-sm md:block">{row.createdBy ?? "-"}</span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
