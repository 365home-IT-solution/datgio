import type { Metadata } from "next";
import { loadAdmin, requirePlatformAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PriceTemplateForm } from "@/features/admin/components/price-template-form";

export const metadata: Metadata = { title: "Thêm mẫu giá" };

export default async function NewPriceTemplatePage() {
  await requirePlatformAdmin();
  const partners = await loadAdmin((api, token) => api.partners(token));
  return (
    <>
      <AdminPageHeader
        title="Thêm mẫu giá"
        description="Bộ cột giá và khung giờ dựng sẵn để áp vào bảng giá của sân."
      />
      <PriceTemplateForm template={null} partners={partners} />
    </>
  );
}
