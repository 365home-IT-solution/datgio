import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CoachForm } from "@/features/coach/components/coach-form";
import { loadCoachCourts } from "@/features/coach/load";

export const metadata: Metadata = { title: "Thêm huấn luyện viên" };

export default async function NewCoachPage() {
  const courts = await loadCoachCourts();
  return (
    <>
      <AdminPageHeader
        title="Thêm huấn luyện viên"
        description="Khách chọn huấn luyện viên của chi nhánh khi đặt sân và trả thêm tiền thuê theo giờ."
      />
      <CoachForm coach={null} courts={courts} />
    </>
  );
}
