import { withRoomLink } from "@/features/room/rooms";
import type { Listing } from "@/features/search/listing";
import { SAMPLE_LISTINGS } from "@/features/search/sample-listings";
import type { SearchCriteria } from "@/features/search/search-params";

export type ListingsResult = {
  listings: Listing[];
  /** true = dữ liệu mẫu (chỉ khi dev), giao diện phải ghi rõ cho người xem */
  isSample: boolean;
};

/**
 * Lấy chỗ ở theo tiêu chí tìm kiếm.
 * Chưa có API dữ liệu đặt phòng: dev trả dữ liệu mẫu để dựng giao diện, production trả rỗng
 * để không bao giờ hiển thị chỗ ở không có thật. Thay thân hàm này khi có API.
 */
export function getListings(criteria: SearchCriteria): ListingsResult {
  if (process.env.NODE_ENV === "production") return { listings: [], isSample: false };

  const listings = SAMPLE_LISTINGS.filter(
    (listing) =>
      (!criteria.locationSlug || listing.locationSlug === criteria.locationSlug) &&
      (criteria.roomType === "all" || listing.roomType === criteria.roomType),
  ).map(withRoomLink);
  return { listings, isSample: true };
}
