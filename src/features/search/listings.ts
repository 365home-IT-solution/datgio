import type { Listing } from "@/features/search/listing";
import type { SearchCriteria } from "@/features/search/search-params";

export type ListingsResult = {
  listings: Listing[];
  /** true = dữ liệu mẫu, giao diện phải ghi rõ cho người xem (hiện không còn dữ liệu mẫu) */
  isSample: boolean;
};

/**
 * Lấy chỗ ở theo tiêu chí tìm kiếm.
 * Chưa có API dữ liệu đặt phòng: trả rỗng để không bao giờ hiển thị chỗ ở không có thật.
 * Thay thân hàm này khi có API.
 */
export function getListings(criteria: SearchCriteria): ListingsResult {
  void criteria;
  return { listings: [], isSample: false };
}
