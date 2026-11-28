import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtPromotionForm } from "@/features/admin/components/court-promotion-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { loadBoardFormData } from "@/features/admin/price-board-data";

export const metadata: Metadata = { title: "Sửa khuyến mãi" };

export default async function EditCourtPromotionPage({
  params,
}: PageProps<"/admin/court-promotions/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [promotion, { courts, timeSlots }] = await Promise.all([
    loadAdmin((api, token) => api.courtPromotion(token, id)),
    loadBoardFormData(),
  ]);
  return (
    <>
      <AdminPageHeader title={promotion.name} description="Sửa khuyến mãi và phạm vi khung giờ." />
      <CourtPromotionForm promotion={promotion} courts={courts} timeSlots={timeSlots} />
    </>
  );
}
