import {
  roomParams,
  roomPath,
  type RoomDetail,
  type RoomParams,
} from "@/features/room/room-detail";
import type { Listing } from "@/features/search/listing";

export type RoomResult = {
  room: RoomDetail;
  /** true = dữ liệu mẫu, giao diện phải ghi rõ cho người xem (hiện không còn dữ liệu mẫu) */
  isSample: boolean;
};

/**
 * Nguồn phòng. Chưa có API dữ liệu đặt phòng: trả rỗng để không bao giờ hiển thị phòng không có thật
 * (trang phòng trả 404). Thay khi có API.
 */
function allRooms(): RoomDetail[] {
  return [];
}

const sameParams = (a: RoomParams, b: RoomParams) =>
  a.roomType === b.roomType &&
  a.location === b.location &&
  a.property === b.property &&
  a.room === b.room;

export function getRoom(params: RoomParams): RoomResult | null {
  const room = allRooms().find((candidate) => sameParams(roomParams(candidate), params));
  return room ? { room, isSample: false } : null;
}

/** Đường dẫn các phòng để dựng sẵn lúc build */
export function getRoomPaths(): RoomParams[] {
  return allRooms().map(roomParams);
}

/** Gắn `href` (phòng đầu tiên của chỗ ở) để thẻ chỗ ở dẫn tới trang phòng */
export function withRoomLink(listing: Listing): Listing {
  const room = allRooms().find((candidate) => candidate.listing.id === listing.id);
  return room ? { ...listing, href: roomPath(room) } : listing;
}
