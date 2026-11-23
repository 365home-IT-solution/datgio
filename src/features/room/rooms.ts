import {
  roomParams,
  roomPath,
  type RoomDetail,
  type RoomParams,
} from "@/features/room/room-detail";
import { SAMPLE_ROOMS } from "@/features/room/sample-rooms";
import type { Listing } from "@/features/search/listing";

export type RoomResult = {
  room: RoomDetail;
  /** true = dữ liệu mẫu (chỉ khi dev), giao diện phải ghi rõ cho người xem */
  isSample: boolean;
};

/**
 * Nguồn phòng. Chưa có API dữ liệu đặt phòng: dev trả dữ liệu mẫu để dựng giao diện, production trả
 * rỗng để không bao giờ hiển thị phòng không có thật (trang phòng trả 404). Thay khi có API.
 */
function allRooms(): RoomDetail[] {
  return process.env.NODE_ENV === "production" ? [] : SAMPLE_ROOMS;
}

const sameParams = (a: RoomParams, b: RoomParams) =>
  a.roomType === b.roomType &&
  a.location === b.location &&
  a.property === b.property &&
  a.room === b.room;

export function getRoom(params: RoomParams): RoomResult | null {
  const room = allRooms().find((candidate) => sameParams(roomParams(candidate), params));
  return room ? { room, isSample: true } : null;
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
