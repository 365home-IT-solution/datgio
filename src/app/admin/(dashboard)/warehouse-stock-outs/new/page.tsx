import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Lập phiếu xuất kho" };

export default async function NewStockOutPage() {
  const [items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title="Lập phiếu xuất kho"
        description="Chọn vật tư, số lượng và lý do xuất. Lưu phiếu là trừ tồn kho; không xuất quá tồn."
      />
      <DocumentForm kind="out" doc={null} items={stockItemOptions(items)} options={options} />
    </>
  );
}
