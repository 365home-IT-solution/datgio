import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { DocumentForm } from "@/features/warehouse/components/document-form";
import { loadWarehouse, stockItemOptions } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Lập phiếu kiểm kê" };

export default async function NewStockCheckPage() {
  const [items, options] = await loadWarehouse((api, token) =>
    Promise.all([api.items(token), api.options(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title="Lập phiếu kiểm kê"
        description="Liệt kê đủ vật tư đang dùng; sửa số đếm thực tế của vật tư nào đếm ra khác. Lưu phiếu là chỉnh tồn kho về số đếm."
      />
      <DocumentForm kind="check" doc={null} items={stockItemOptions(items)} options={options} />
    </>
  );
}
