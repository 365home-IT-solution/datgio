import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { RoomForm } from "@/features/admin/components/room-form";

export const metadata: Metadata = { title: "Thêm phòng" };

export default async function NewRoomPage() {
  const [branches, roomTypes, amenities] = await loadAdmin((api, token) =>
    Promise.all([api.branches(token), api.roomTypes(token), api.amenities(token)]),
  );

  return (
    <>
      <AdminPageHeader
        title="Thêm phòng"
        description="Điền thông tin cơ bản và giá; ảnh, khung giờ và giá theo ngày sẽ làm ở đợt sau."
      />
      <RoomForm room={null} branches={branches} roomTypes={roomTypes} amenities={amenities} />
    </>
  );
}
