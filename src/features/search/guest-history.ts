import { withRoomLink } from "@/features/room/rooms";
import type { Listing } from "@/features/search/listing";
import { SAMPLE_LISTINGS } from "@/features/search/sample-listings";

export type GuestHistory = {
  /** Phòng đã xem, mới nhất trước */
  viewed: Listing[];
  booked: Listing[];
  /** true = dữ liệu mẫu (chỉ khi dev), giao diện phải ghi rõ cho người xem */
  isSample: boolean;
};

const byIds = (ids: string[]) =>
  ids.flatMap((id) => {
    const listing = SAMPLE_LISTINGS.find((candidate) => candidate.id === id);
    return listing ? [withRoomLink(listing)] : [];
  });

/**
 * Phòng khách đã xem và đã đặt.
 * Chưa có tài khoản khách, trang chi tiết phòng và đặt phòng: dev trả dữ liệu mẫu để dựng giao diện,
 * production trả rỗng (section tự ẩn). Thay thân hàm này khi có API tài khoản khách.
 */
export function getGuestHistory(): GuestHistory {
  if (process.env.NODE_ENV === "production") return { viewed: [], booked: [], isSample: false };

  return {
    viewed: byIds([
      "ld-suong-mai-homestay",
      "ct-may-tay-do-homestay",
      "ct-song-hau-grand",
      "ld-doi-thong-villa",
      "ct-phuong-nam-mini-house",
    ]),
    booked: byIds(["ct-ben-ninh-riverside", "ld-hoa-da-quy-hotel"]),
    isSample: true,
  };
}
