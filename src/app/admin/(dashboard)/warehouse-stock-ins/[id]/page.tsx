import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { idParam, loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Phiếu nhập kho" };

export default async function EditStockInPage({
  params,
}: PageProps<"/admin/warehouse-stock-ins/[id]">) {
  const id = idParam((await params).id);
  const [doc, items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.stockIn(token, id), api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title={doc.code}
        description={`Nhập ${formatDateTime(doc.receivedAt)}, tổng ${formatMoney(doc.totalAmount)}${doc.createdBy ? `, lập bởi ${doc.createdBy}` : ""}. Sửa hoặc xoá phiếu thì tồn kho điều chỉnh theo.`}
      />
      <DocumentForm
        kind="in"
        doc={doc}
        items={stockItemOptions(
          items,
          doc.items.map((line) => line.itemId),
        )}
        options={options}
      />
    </>
  );
}
