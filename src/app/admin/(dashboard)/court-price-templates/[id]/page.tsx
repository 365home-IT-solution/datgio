import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PriceTemplateForm } from "@/features/admin/components/price-template-form";

export const metadata: Metadata = { title: "Sửa mẫu giá" };

export default async function EditPriceTemplatePage({
  params,
}: PageProps<"/admin/court-price-templates/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [template, partners] = await Promise.all([
    loadAdmin((api, token) => api.priceTemplate(token, id)),
    loadAdmin((api, token) => api.partners(token)),
  ]);
  return (
    <>
      <AdminPageHeader
        title={template.name}
        description="Sửa mẫu không đổi bảng giá của sân đã áp mẫu này."
      />
      <PriceTemplateForm template={template} partners={partners} />
    </>
  );
}
