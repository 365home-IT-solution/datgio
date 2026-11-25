import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtForm } from "@/features/admin/components/court-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Thêm sân" };

export default async function NewCourtPage() {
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
