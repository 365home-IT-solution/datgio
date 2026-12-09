import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtCatalogList } from "@/features/admin/components/court-catalog-list";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Danh mục sân" };

/** Danh mục dùng khi tạo sân: môn thể thao, tiện ích và dịch vụ đi kèm */
export default async function CourtCatalogPage() {
  const [categories, amenities, services, stock] = await loadAdmin((api, token) =>
    Promise.all([
      api.sportCategories(token),
      api.courtAmenities(token),
      api.courtServices(token),
      api.rentalItems(token),
    ]),
  );

  return (
    <>
      <AdminPageHeader
        title="Danh mục sân"
        description="Môn thể thao, tiện ích và dịch vụ đi kèm để chọn khi thêm, sửa sân."
      />
      <section
        aria-labelledby="categories-heading"
        className="flex flex-col gap-4 rounded-3xl bg-background p-5"
      >
        <h2 id="categories-heading" className="text-[22px] leading-tight font-semibold">
          Danh mục (môn thể thao)
        </h2>
        <CourtCatalogList kind="category" items={categories} />
      </section>
      <section
        aria-labelledby="amenities-heading"
        className="flex flex-col gap-4 rounded-3xl bg-background p-5"
      >
        <h2 id="amenities-heading" className="text-[22px] leading-tight font-semibold">
          Tiện ích
        </h2>
        <CourtCatalogList kind="amenity" items={amenities} />
      </section>
      <section
        aria-labelledby="services-heading"
        className="flex flex-col gap-4 rounded-3xl bg-background p-5"
      >
        <h2 id="services-heading" className="text-[22px] leading-tight font-semibold">
          Dịch vụ đi kèm
        </h2>
        <CourtCatalogList
          kind="service"
          items={services}
          rentableItems={stock.filter((item) => item.isActive)}
        />
      </section>
    </>
  );
}
