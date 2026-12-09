import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { WarehouseItemForm } from "@/features/warehouse/components/item-form";
import { loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Thêm vật tư" };

export default async function NewWarehouseItemPage() {
  const options = await loadWarehouse((api, token) => api.options(token));
  return (
    <>
      <AdminPageHeader
        title="Thêm vật tư"
        description="Khai báo vật tư, đơn vị tính và tồn kho ban đầu. Sau đó tồn kho đổi qua phiếu nhập, xuất, kiểm kê."
      />
      <WarehouseItemForm item={null} options={options} />
    </>
  );
}
