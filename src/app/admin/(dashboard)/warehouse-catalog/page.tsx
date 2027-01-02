import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CatalogManager } from "@/features/warehouse/components/catalog-manager";
import { loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Đơn vị và nhóm vật tư" };

export default async function WarehouseCatalogPage() {
  await requirePlatformAdmin();
  const [units, categories] = await loadWarehouse((api, token) =>
    Promise.all([api.catalog(token, "units"), api.catalog(token, "categories")]),
  );
  return (
    <>
      <AdminPageHeader
        title="Đơn vị và nhóm vật tư"
        description="Đơn vị tính (cái, chai, thùng...) và nhóm vật tư. Báo cáo tài chính cộng chi phí vật tư theo nhóm."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <CatalogManager
          kind="units"
          title="Đơn vị tính"
          description="Mục đang có vật tư dùng thì không xoá được."
          rows={units}
        />
        <CatalogManager
          kind="categories"
          title="Nhóm vật tư"
          description="Ví dụ: dụng cụ thể thao, đồ uống, vệ sinh, bảo trì."
          rows={categories}
        />
      </div>
    </>
  );
}
