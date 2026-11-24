import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtForm } from "@/features/admin/components/court-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { RoomThumb } from "@/features/admin/components/room-thumb";

export const metadata: Metadata = { title: "Sửa sân" };

export default async function EditCourtPage({ params }: PageProps<"/admin/courts/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [court, categories, branches, amenities, services] = await loadAdmin((api, token) =>
    Promise.all([
      api.court(token, id),
      api.sportCategories(token),
      api.branches(token),
      api.courtAmenities(token),
      api.courtServices(token),
    ]),
  );

  return (
    <>
      <div className="flex items-center gap-4">
        <RoomThumb name={court.name} color={null} imageUrl={court.coverUrl} size={72} />
        <div className="min-w-0 flex-1">
          <AdminPageHeader
            title={court.name}
            description={`${court.category.name} · ${court.isActive ? "Đang hiển thị" : "Đã ẩn"} · đường dẫn: ${court.slug}`}
          />
        </div>
      </div>
      <CourtForm
        court={court}
        categories={categories}
        branches={branches}
        amenities={amenities}
        services={services}
      />
    </>
  );
}
