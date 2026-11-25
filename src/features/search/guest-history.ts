import type { Listing } from "@/features/search/listing";

export type GuestHistory = {
  /** Phòng đã xem, mới nhất trước */
  viewed: Listing[];
  booked: Listing[];
  /** true = dữ liệu mẫu, giao diện phải ghi rõ cho người xem (hiện không còn dữ liệu mẫu) */
  isSample: boolean;
};

/**
 * Phòng khách đã xem và đã đặt.
 * Chưa có API lịch sử của khách: trả rỗng (section tự ẩn). Thay thân hàm này khi có API.
 */
export function getGuestHistory(): GuestHistory {
  return { viewed: [], booked: [], isSample: false };
}
