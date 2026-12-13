import { Download, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { loadWarehouse } from "@/features/warehouse/load";
import { HANDOVER_LABELS } from "@/types/warehouse";

export const metadata: Metadata = { title: "Phiếu kiểm kê" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_6rem_minmax(0,1fr)]";

/** Phiếu kiểm kê (như WarehouseStockCheckResource của 365sport) kèm trạng thái bàn giao ca */
export default async function WarehouseStockChecksPage() {
  const rows = await loadWarehouse((api, token) => api.stockChecks(token));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Phiếu kiểm kê</h1>
          <p className="text-sm text-muted-foreground">
            Đếm thực tế từng vật tư; lưu phiếu là chỉnh tồn kho về đúng số đếm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5 text-sm">
            <a href="/api/admin/warehouse-stock-checks/export" download>
              <Download aria-hidden />
              Xuất Excel
            </a>
          </Button>
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link prefetch={false} href={routes.adminWarehouseStockCheckNew}>
              <Plus aria-hidden />
              Lập phiếu kiểm kê
            </Link>
          </Button>
        </div>
      </section>
      <ListCard label="Danh sách phiếu kiểm kê">
        <TableHead
          cols={COLS}
          labels={["Mã phiếu", "Ngày kiểm", "Số dòng", "Số lệch", "Bàn giao ca"]}
        />
        {rows.length === 0 ? (
          <EmptyRows>Chưa có phiếu kiểm kê nào.</EmptyRows>
        ) : (
          rows.map((row) => (
            <TableRow key={row.id} cols={COLS} href={routes.adminWarehouseStockCheck(row.id)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.code}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.branchName ?? "Mọi chi nhánh"}
                </span>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(row.checkedAt)}</span>
              <span className="hidden text-sm tabular-nums md:block">{row.itemCount}</span>
              <span className="text-right text-sm tabular-nums md:text-left">
                {row.mismatchCount}
              </span>
              <span className="hidden md:block">
                {row.handoverStatus ? (
                  <StatusPill tone={row.handoverStatus === "confirmed" ? "good" : "bad"}>
                    {HANDOVER_LABELS[row.handoverStatus] ?? row.handoverStatus}
                  </StatusPill>
                ) : (
                  <span className="text-sm text-muted-foreground">Chưa bàn giao</span>
                )}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
