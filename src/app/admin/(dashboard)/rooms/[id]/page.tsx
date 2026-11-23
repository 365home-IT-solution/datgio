import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { RoomForm } from "@/features/admin/components/room-form";
import { RoomThumb } from "@/features/admin/components/room-thumb";

export const metadata: Metadata = { title: "Sửa phòng" };

export default async function EditRoomPage({ params }: PageProps<"/admin/rooms/[id]">) {
  const { id } = await params;
  if (!/^[0-9A-Za-z]{26}$/.test(id)) notFound();
  const [room, branches, roomTypes, amenities] = await loadAdmin((api, token) =>
    Promise.all([
      api.room(token, id),
      api.branches(token),
      api.roomTypes(token),
      api.amenities(token),
    ]),
  );

  return (
    <>
      <div className="flex items-center gap-4">
        <RoomThumb
          name={room.name}
          color={room.thumbnailColor}
          imageUrl={room.coverUrl}
          size={72}
        />
        <div className="min-w-0 flex-1">
          <AdminPageHeader
            title={room.name}
            description={`${room.isActive ? "Đang hiển thị" : "Đã ẩn"} · đường dẫn: ${room.slug}`}
          />
        </div>
      </div>
      <RoomForm room={room} branches={branches} roomTypes={roomTypes} amenities={amenities} />
    </>
  );
}
