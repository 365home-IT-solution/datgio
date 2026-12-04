import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Lập phiếu nhập kho" };

export default async function NewStockInPage() {
  const [items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title="Lập phiếu nhập kho"
        description="Chọn vật tư, số lượng và đơn giá nhập. Lưu phiếu là cộng tồn kho."
      />
      <DocumentForm kind="in" doc={null} items={stockItemOptions(items)} options={options} />
    </>
  );
}
