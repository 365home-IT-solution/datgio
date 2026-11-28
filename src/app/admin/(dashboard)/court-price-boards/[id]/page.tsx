import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PriceBoardForm } from "@/features/admin/components/price-board-form";
import { loadBoardFormData } from "@/features/admin/price-board-data";

export const metadata: Metadata = { title: "Sửa bảng giá nâng cao" };

export default async function EditPriceBoardPage({
  params,
}: PageProps<"/admin/court-price-boards/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [board, { partners, courts, timeSlots }] = await Promise.all([
    loadAdmin((api, token) => api.priceBoard(token, id)),
    loadBoardFormData(),
  ]);

  return (
    <>
      <AdminPageHeader
        title={board.name}
        description="Sửa có hiệu lực ngay với đơn mới; đơn đã đặt giữ giá cũ."
      />
      <PriceBoardForm
        board={board}
        preset={null}
        partners={partners}
        courts={courts}
        timeSlots={timeSlots}
      />
    </>
  );
}
