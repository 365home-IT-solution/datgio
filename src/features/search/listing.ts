import type { BookingMode, RoomType } from "@/features/search/search-params";

/**
 * Chỗ ở trong kết quả tìm kiếm và các hàm thuần lọc / sắp xếp / tính giá (không React, không DOM).
 */

export const AMENITIES = [
  { id: "bathtub", label: "Bồn tắm" },
  { id: "balcony", label: "Ban công" },
  { id: "kitchen", label: "Bếp riêng" },
  { id: "projector", label: "Máy chiếu" },
  { id: "washer", label: "Máy giặt" },
  { id: "parking", label: "Chỗ đậu ô tô" },
  { id: "pets", label: "Cho phép thú cưng" },
] as const;

export type AmenityId = (typeof AMENITIES)[number]["id"];

/** Một khung giờ của hình thức đặt theo giờ, vd khung 2 giờ giá 180.000 ₫. */
export type HourSlot = {
  hours: number;
  /** Giá sau giảm (VND) */
  price: number;
};

export type Listing = {
  id: string;
  name: string;
  locationSlug: string;
  roomType: Exclude<RoomType, "all">;
  /** Hạng sao, 0 = chưa xếp hạng */
  stars: number;
  /** Khu vực hiển thị, vd "Ninh Kiều, Cần Thơ" */
  area: string;
  /** Toạ độ [vĩ độ, kinh độ] để đặt nhãn trên bản đồ */
  position: [number, number];
  /** URL ảnh, ảnh đầu là ảnh đại diện */
  photos: string[];
  /**
   * Mô tả dài (đối tác nhập): nơi lưu trú gần khu vực nổi bật nào,
   * vd "Cách bến Ninh Kiều 450 m · Cách chợ đêm Tây Đô 1,2 km". Hiện dưới dòng địa chỉ.
   */
  longDescription: string;
  /** Mô tả ngắn (đối tác nhập): điểm đặc biệt, vd "Ban công nhìn sông Hậu, có bồn tắm" */
  shortDescription?: string;
  /** Tiện ích, dùng cho bộ lọc (không hiện trên thẻ) */
  amenities: AmenityId[];
  /** Điểm đánh giá 0–10 */
  rating: number;
  reviewCount: number;
  /**
   * Số phòng còn trống khi đã ít (hiện cảnh báo); 0 = hết phòng. Hình thức theo giờ: số phòng trống
   * trong ngày đã chọn.
   */
  roomsLeft?: number;
  /** Các khung giờ của hình thức theo giờ; thẻ hiện khung có giá thấp nhất */
  hourSlots: HourSlot[];
  /** Giá sau giảm (VND) của hình thức qua đêm và theo ngày */
  prices: Record<Exclude<BookingMode, "hour">, number>;
  /** Phần trăm giảm giá so với giá gốc, 0 = không giảm */
  discountPercent: number;
  /** Trang phòng mà thẻ dẫn tới (phòng đầu tiên của chỗ ở); không có thì thẻ không bấm được */
  href?: string;
};

export const SORT_OPTIONS = [
  { value: "relevance", label: "Phù hợp nhất" },
  { value: "price-asc", label: "Giá thấp nhất" },
  { value: "price-desc", label: "Giá cao nhất" },
  { value: "rating", label: "Điểm đánh giá cao nhất" },
  { value: "reviews", label: "Được đánh giá nhiều nhất" },
  { value: "discount", label: "Giảm giá nhiều nhất" },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]["value"];

export const RATING_OPTIONS = [7, 8, 9] as const;

export type ListingFilters = {
  /** Tìm theo tên hoặc khu vực, không phân biệt dấu */
  query: string;
  /** Khoảng giá [thấp, cao] (VND); null = không lọc giá */
  priceRange: [number, number] | null;
  amenities: AmenityId[];
  /** Điểm đánh giá tối thiểu; null = mọi điểm */
  minRating: number | null;
  /** Chỉ hiện chỗ nghỉ còn phòng */
  onlyAvailable: boolean;
  /** Chỉ hiện chỗ ở đang giảm giá */
  onlyDiscount: boolean;
  /** Chỉ hiện chỗ ở "Được khách yêu thích" (`isGuestFavorite`) */
  guestFavorite: boolean;
  /** Chỉ hiện khách sạn từ `HIGH_STARS` sao */
  highStars: boolean;
};

/** Hạng sao tối thiểu của bộ lọc "Khách sạn 4 sao trở lên" */
export const HIGH_STARS = 4;

export const EMPTY_FILTERS: ListingFilters = {
  query: "",
  priceRange: null,
  amenities: [],
  minRating: null,
  onlyAvailable: false,
  onlyDiscount: false,
  guestFavorite: false,
  highStars: false,
};

/** Chữ thường, bỏ dấu tiếng Việt: "Đà Lạt" → "da lat". */
function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();
}

const PRICE_STEP = 10_000;

/** Khung giờ có giá thấp nhất; null khi chỗ ở không nhận đặt theo giờ. */
export function cheapestHourSlot(listing: Listing): HourSlot | null {
  return listing.hourSlots.reduce<HourSlot | null>(
    (best, slot) => (!best || slot.price < best.price ? slot : best),
    null,
  );
}

/** Giá hiển thị theo hình thức đặt; theo giờ = giá khung giờ thấp nhất. */
export function listingPrice(listing: Listing, mode: BookingMode): number {
  if (mode === "hour") return cheapestHourSlot(listing)?.price ?? 0;
  return listing.prices[mode];
}

/** Dòng chú thích dưới giá, vd "cho khung 2 giờ". */
export function priceUnit(listing: Listing, mode: BookingMode): string {
  if (mode === "overnight") return "cho một đêm";
  if (mode === "day") return "mỗi ngày";
  const slot = cheapestHourSlot(listing);
  return slot ? `cho khung ${slot.hours} giờ` : "";
}

/** Câu báo phòng trống; null khi còn nhiều phòng (không cần báo). */
export function roomsLeftText(listing: Listing, mode: BookingMode): string | null {
  if (listing.roomsLeft === undefined) return null;
  if (listing.roomsLeft <= 0) return mode === "hour" ? "Hết phòng trong ngày" : "Đã hết phòng";
  return mode === "hour"
    ? `Chỉ còn ${listing.roomsLeft} phòng trống trong ngày`
    : `Chỉ còn ${listing.roomsLeft} phòng trống`;
}

/** Giá gốc trước giảm, làm tròn tới nghìn đồng; null khi không giảm giá. */
export function originalPrice(listing: Listing, mode: BookingMode): number | null {
  if (listing.discountPercent <= 0) return null;
  const price = listingPrice(listing, mode) / (1 - listing.discountPercent / 100);
  return Math.round(price / 1000) * 1000;
}

/** Mức trần của thanh trượt giá: giá cao nhất, làm tròn lên bội số 10.000 đ. */
export function priceCeiling(listings: Listing[], mode: BookingMode): number {
  const highest = Math.max(0, ...listings.map((listing) => listingPrice(listing, mode)));
  return Math.ceil(highest / PRICE_STEP) * PRICE_STEP;
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;
}

export function formatRating(score: number): string {
  return score.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Điểm đánh giá tối thiểu để gắn nhãn "Được khách yêu thích". */
const GUEST_FAVORITE_RATING = 9;

export function isGuestFavorite(listing: Listing): boolean {
  return listing.rating >= GUEST_FAVORITE_RATING;
}

export function ratingLabel(score: number): string {
  if (score >= 9) return "Tuyệt hảo";
  if (score >= 8) return "Rất tốt";
  if (score >= 7) return "Tốt";
  return "Hài lòng";
}

export function countActiveFilters(filters: ListingFilters): number {
  return (
    (filters.query.trim() ? 1 : 0) +
    (filters.priceRange ? 1 : 0) +
    filters.amenities.length +
    (filters.minRating !== null ? 1 : 0) +
    (filters.onlyAvailable ? 1 : 0) +
    (filters.onlyDiscount ? 1 : 0) +
    (filters.guestFavorite ? 1 : 0) +
    (filters.highStars ? 1 : 0)
  );
}

export function filterListings(
  listings: Listing[],
  filters: ListingFilters,
  mode: BookingMode,
): Listing[] {
  const query = foldText(filters.query);
  return listings.filter((listing) => {
    if (query && !foldText(`${listing.name} ${listing.area}`).includes(query)) return false;
    // Chỗ ở không có khung giờ thì không nhận đặt theo giờ
    if (mode === "hour" && listing.hourSlots.length === 0) return false;
    const price = listingPrice(listing, mode);
    if (filters.priceRange && (price < filters.priceRange[0] || price > filters.priceRange[1])) {
      return false;
    }
    if (filters.minRating !== null && listing.rating < filters.minRating) return false;
    if (filters.onlyAvailable && listing.roomsLeft === 0) return false;
    if (filters.onlyDiscount && listing.discountPercent <= 0) return false;
    if (filters.guestFavorite && !isGuestFavorite(listing)) return false;
    if (filters.highStars && listing.stars < HIGH_STARS) return false;
    return filters.amenities.every((amenity) => listing.amenities.includes(amenity));
  });
}

/** Trả về mảng mới; "phù hợp nhất" giữ nguyên thứ tự nguồn dữ liệu trả về. */
export function sortListings(listings: Listing[], sort: SortOption, mode: BookingMode): Listing[] {
  const sorted = [...listings];
  const price = (listing: Listing) => listingPrice(listing, mode);
  if (sort === "price-asc") sorted.sort((a, b) => price(a) - price(b));
  if (sort === "price-desc") sorted.sort((a, b) => price(b) - price(a));
  if (sort === "rating")
    sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  if (sort === "reviews") sorted.sort((a, b) => b.reviewCount - a.reviewCount);
  if (sort === "discount") sorted.sort((a, b) => b.discountPercent - a.discountPercent);
  return sorted;
}
