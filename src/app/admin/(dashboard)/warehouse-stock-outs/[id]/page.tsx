import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime } from "@/features/admin/format";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { idParam, loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Phiếu xuất kho" };

export default async function EditStockOutPage({
  params,
}: PageProps<"/admin/warehouse-stock-outs/[id]">) {
  const id = idParam((await params).id);
  const [doc, items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.stockOut(token, id), api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title={doc.code}
        description={`Xuất ${formatDateTime(doc.issuedAt)}${doc.createdBy ? `, lập bởi ${doc.createdBy}` : ""}. Sửa hoặc xoá phiếu thì tồn kho điều chỉnh theo.`}
      />
      <DocumentForm
        kind="out"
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
