import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtForm } from "@/features/admin/components/court-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { requireAdmin } from "@/features/auth/session";

export const metadata: Metadata = { title: "Thêm sân" };

export default async function NewCourtPage() {
  // Đối tác không tạo sân ở form admin (backend chỉ cho admin)
  if ((await requireAdmin()).kind === "partner") redirect(routes.partnerCourts);
  const [categories, amenities, services, partners] = await loadAdmin((api, token) =>
    Promise.all([
      api.sportCategories(token),
      api.courtAmenities(token),
      api.courtServices(token),
      api.partners(token),
    ]),
  );

  return (
    <>
      <AdminPageHeader
        title="Thêm sân"
        description="Nhập thông tin sân, địa chỉ, số lượng sân chơi và bảng giá theo khung giờ. Lịch đặt sân sẽ làm ở đợt sau."
      />
      <CourtForm
        court={null}
        categories={categories}
        amenities={amenities}
        services={services}
        partners={partners}
      />
    </>
  );
}
