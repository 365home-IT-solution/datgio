import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtForm } from "@/features/admin/components/court-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Thêm sân" };

export default async function NewCourtPage() {
  const [categories, branches, amenities, services] = await loadAdmin((api, token) =>
    Promise.all([
      api.sportCategories(token),
      api.branches(token),
      api.courtAmenities(token),
      api.courtServices(token),
    ]),
  );

  return (
    <>
      <AdminPageHeader
        title="Thêm sân"
        description="Chọn ảnh, danh mục và điền thông số, giá thuê mỗi giờ. Lịch đặt sân sẽ làm ở đợt sau."
      />
      <CourtForm
        court={null}
        categories={categories}
        branches={branches}
        amenities={amenities}
        services={services}
      />
    </>
  );
}
