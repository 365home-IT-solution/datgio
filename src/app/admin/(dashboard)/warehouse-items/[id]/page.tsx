import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime } from "@/features/admin/format";
import { WarehouseItemForm } from "@/features/warehouse/components/item-form";
import { formatQty } from "@/features/warehouse/format";
import { idParam, loadWarehouse } from "@/features/warehouse/load";
import { MOVEMENT_LABELS } from "@/types/warehouse";

export const metadata: Metadata = { title: "Sửa vật tư" };

export default async function EditWarehouseItemPage({
  params,
}: PageProps<"/admin/warehouse-items/[id]">) {
  const id = idParam((await params).id);
  const [item, movements, options] = await loadWarehouse((api, token) =>
    Promise.all([api.item(token, id), api.movements(token, id), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title={item.name}
        description={`Tồn ${formatQty(item.quantity)} ${item.unitName ?? ""}, dự phòng ${formatQty(item.quantityReserve)}.`}
      />
      {item.sku && (
        <div className="flex">
          <Button asChild variant="outline" className="h-11 rounded-full px-5 text-sm">
            <Link prefetch={false} href={routes.adminWarehouseItemQr(item.id)}>
              In nhãn QR
            </Link>
          </Button>
        </div>
      )}
      <WarehouseItemForm item={item} options={options} />

      <section aria-label="Lịch sử biến động" className="rounded-3xl bg-background p-5 md:p-8">
        <h2 className="text-lg font-semibold">Lịch sử biến động</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Nhập, xuất, kiểm kê và sửa tay số tồn, mới nhất trước, kèm số tồn sau mỗi lần.
        </p>
        {movements.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có biến động nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-xl text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-normal">Thời điểm</th>
                  <th className="py-2 pr-4 font-normal">Loại</th>
                  <th className="py-2 pr-4 font-normal">Mã phiếu</th>
                  <th className="py-2 pr-4 text-right font-normal">Thay đổi</th>
                  <th className="py-2 pr-4 text-right font-normal">Tồn sau</th>
                  <th className="py-2 font-normal">Người làm</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((move) => (
                  <tr key={move.id} className="border-t">
                    <td className="py-2 pr-4">{formatDateTime(move.occurredAt)}</td>
                    <td className="py-2 pr-4">{MOVEMENT_LABELS[move.type]}</td>
                    <td className="py-2 pr-4">{move.documentCode}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {move.quantityChange > 0 ? "+" : ""}
                      {formatQty(move.quantityChange)}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {formatQty(move.balanceAfter)}
                    </td>
                    <td className="py-2">{move.createdBy ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
