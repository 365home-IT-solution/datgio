import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime } from "@/features/admin/format";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { HandoverForm } from "@/features/warehouse/components/handover-form";
import { idParam, loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Phiếu kiểm kê" };

export default async function EditStockCheckPage({
  params,
}: PageProps<"/admin/warehouse-stock-checks/[id]">) {
  const id = idParam((await params).id);
  const [doc, items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.stockCheck(token, id), api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title={doc.code}
        description={`Kiểm ${formatDateTime(doc.checkedAt)}${doc.createdBy ? `, lập bởi ${doc.createdBy}` : ""}. Sửa phiếu thì tồn kho điều chỉnh theo và kết quả bàn giao được làm lại.`}
      />
      <HandoverForm check={doc} />
      <DocumentForm
        kind="check"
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
