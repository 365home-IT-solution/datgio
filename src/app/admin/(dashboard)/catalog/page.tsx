import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { CatalogList } from "@/features/admin/components/catalog-list";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Danh mục" };

/** Danh mục dùng khi tạo phòng: loại phòng và tiện ích */
export default async function CatalogPage() {
  const [roomTypes, amenities] = await loadAdmin((api, token) =>
    Promise.all([api.roomTypes(token), api.amenities(token)]),
  );

  return (
    <>
      <AdminPageHeader
        title="Danh mục"
        description="Loại phòng và tiện ích để chọn khi thêm, sửa phòng."
      />
      <section
        aria-labelledby="room-types-heading"
        className="flex flex-col gap-4 rounded-3xl bg-background p-5"
      >
        <h2 id="room-types-heading" className="text-[22px] leading-tight font-semibold">
          Loại phòng
        </h2>
        <CatalogList kind="roomType" items={roomTypes} />
      </section>
      <section
        aria-labelledby="amenities-heading"
        className="flex flex-col gap-4 rounded-3xl bg-background p-5"
      >
        <h2 id="amenities-heading" className="text-[22px] leading-tight font-semibold">
          Tiện ích
        </h2>
        <CatalogList kind="amenity" items={amenities} />
      </section>
    </>
  );
}
