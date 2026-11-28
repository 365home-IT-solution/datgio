import type { Metadata } from "next";
import { CourtPromotionForm } from "@/features/admin/components/court-promotion-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { loadBoardFormData } from "@/features/admin/price-board-data";

export const metadata: Metadata = { title: "Thêm khuyến mãi" };

export default async function NewCourtPromotionPage() {
  const { courts, timeSlots } = await loadBoardFormData();
  return (
    <>
      <AdminPageHeader
        title="Thêm khuyến mãi"
        description="Giảm hoặc tăng giá theo khung giờ của sân chơi trong một khoảng ngày."
      />
      <CourtPromotionForm promotion={null} courts={courts} timeSlots={timeSlots} />
    </>
  );
}
