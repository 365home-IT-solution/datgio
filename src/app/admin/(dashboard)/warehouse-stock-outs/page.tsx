import { Download, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Phiếu xuất kho" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,1.2fr)]";

/** Phiếu xuất kho (như WarehouseStockOutResource của 365sport); chi phí vật tư trong báo cáo tính từ các phiếu này */
export default async function WarehouseStockOutsPage() {
  const rows = await loadWarehouse((api, token) => api.stockOuts(token));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Phiếu xuất kho</h1>
          <p className="text-sm text-muted-foreground">
            Lập phiếu là trừ tồn kho, không xuất quá tồn. Chi phí vật tư trong báo cáo tài chính
            tính từ các phiếu này.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5 text-sm">
            <a href="/api/admin/warehouse-stock-outs/export" download>
              <Download aria-hidden />
              Xuất Excel
            </a>
          </Button>
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link prefetch={false} href={routes.adminWarehouseStockOutNew}>
              <Plus aria-hidden />
              Lập phiếu xuất
            </Link>
          </Button>
        </div>
      </section>
      <ListCard label="Danh sách phiếu xuất">
        <TableHead
          cols={COLS}
          labels={["Mã phiếu", "Ngày xuất", "Người nhận", "Số dòng", "Lý do"]}
        />
        {rows.length === 0 ? (
          <EmptyRows>Chưa có phiếu xuất nào.</EmptyRows>
        ) : (
          rows.map((row) => (
            <TableRow key={row.id} cols={COLS} href={routes.adminWarehouseStockOut(row.id)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.code}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.branchName ?? "Mọi chi nhánh"}
                </span>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(row.issuedAt)}</span>
              <span className="hidden truncate text-sm md:block">{row.issuedTo ?? "-"}</span>
              <span className="text-right text-sm tabular-nums md:text-left">{row.itemCount}</span>
              <span className="hidden truncate text-sm md:block">{row.reasons || "-"}</span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
