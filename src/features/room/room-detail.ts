import {
  isOvernight,
  shortDate,
  weekdayLabel,
  type RoomSlot,
} from "@/features/booking/room-availability";
import type { Listing } from "@/features/search/listing";
import type { RoomType } from "@/features/search/search-params";
import { routes } from "@/constants/routes";

/**
 * Phòng trong một chỗ ở (trang chi tiết phòng) và các hàm thuần tính giá. Không React, không DOM.
 */

/**
 * Phần đầu đường dẫn trang phòng theo loại chỗ ở, giữ như 365home.vn (`/homestay/...`,
 * `/khach-san/...`). `mini_house`, `tower` chưa có trên 365home.vn nên đặt tên tiếng Anh.
 */
export const ROOM_TYPE_PATHS: Record<Exclude<RoomType, "all">, string> = {
  homestay: "homestay",
  hotel: "khach-san",
  villa: "villa",
  motel: "nha-nghi",
  apartment: "chung-cu",
  mini_house: "mini-house",
  tower: "tower",
};

export const ROOM_AMENITIES = {
  projector: "Máy chiếu",
  netflix: "Netflix",
  wifi: "Wifi",
  loveseat: "Ghế tình yêu",
  sofa: "Sofa",
  mirror: "Gương toàn thân",
  kettle: "Ấm đun siêu tốc",
  toilet: "Nhà vệ sinh riêng",
  aircon: "Máy lạnh",
  fridge: "Tủ lạnh",
  tripod: "Tripod quay chụp",
  rack: "Giá treo quần áo",
  games: "Trò chơi giải trí",
  bathtub: "Bồn tắm",
  balcony: "Ban công",
  kitchen: "Bếp riêng",
  washer: "Máy giặt",
  parking: "Chỗ đậu ô tô",
  pets: "Cho phép thú cưng",
} as const;

export type RoomAmenityId = keyof typeof ROOM_AMENITIES;

/** Nhóm tiện nghi trong cửa sổ "Hiển thị tất cả tiện nghi" (theo thứ tự hiện) */
export const AMENITY_GROUPS: { title: string; ids: RoomAmenityId[] }[] = [
  { title: "Giải trí", ids: ["projector", "netflix", "games", "tripod"] },
  { title: "Phòng ngủ và nội thất", ids: ["sofa", "loveseat", "mirror", "rack"] },
  { title: "Phòng tắm", ids: ["toilet", "bathtub"] },
  { title: "Hệ thống làm mát", ids: ["aircon"] },
  { title: "Internet", ids: ["wifi"] },
  { title: "Bếp và ăn uống", ids: ["kettle", "fridge", "kitchen"] },
  { title: "Giặt là", ids: ["washer"] },
  { title: "Ngoài trời", ids: ["balcony"] },
  { title: "Đỗ xe và vật nuôi", ids: ["parking", "pets"] },
];

/** Dịch vụ thêm khách chọn kèm khi đặt phòng, tính theo lần */
export type ExtraService = { id: string; name: string; price: number };

export const REVIEW_CATEGORIES = [
  { id: "cleanliness", label: "Mức độ sạch sẽ" },
  { id: "accuracy", label: "Độ chính xác" },
  { id: "checkin", label: "Nhận phòng" },
  { id: "communication", label: "Giao tiếp" },
  { id: "location", label: "Vị trí" },
  { id: "value", label: "Giá trị" },
] as const;

export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number]["id"];

export type RoomReview = {
  id: string;
  author: string;
  /** yyyy-MM-dd */
  date: string;
  /** Điểm 0–10, cùng thang với điểm chỗ ở */
  score: number;
  comment: string;
};

export type RoomDetail = {
  slug: string;
  name: string;
  /** Chỗ ở chứa phòng: tên, khu vực, toạ độ, điểm đánh giá */
  listing: Listing;
  maxGuests: number;
  /** Câu giới thiệu ngắn, in đậm đầu phần mô tả */
  tagline: string;
  /** Các ý mô tả phòng, mỗi ý một dòng */
  highlights: string[];
  /** Câu kết của phần mô tả */
  closing: string;
  photos: string[];
  amenities: RoomAmenityId[];
  services: ExtraService[];
  /** Khung giờ trong ngày; `end` nhỏ hơn `start` là khung qua đêm */
  slots: RoomSlot[];
  /** Giá một khung giờ ban ngày (VND) */
  slotPrice: number;
  /** Giá khung qua đêm (VND) */
  overnightPrice: number;
  categoryScores: Record<ReviewCategory, number>;
  /** Đánh giá gần đây (không phải toàn bộ `listing.reviewCount`) */
  reviews: RoomReview[];
};

export type RoomParams = { roomType: string; location: string; property: string; room: string };

export function roomParams(room: RoomDetail): RoomParams {
  return {
    roomType: ROOM_TYPE_PATHS[room.listing.roomType],
    location: room.listing.locationSlug,
    property: room.listing.id,
    room: room.slug,
  };
}

export function roomPath(room: RoomDetail): string {
  const params = roomParams(room);
  return routes.room(params.roomType, params.location, params.property, params.room);
}

export function slotPrice(room: RoomDetail, slot: RoomSlot): number {
  return isOvernight(slot) ? room.overnightPrice : room.slotPrice;
}

/** Giảm thêm khi đặt nhiều khung giờ, như 365home.vn: 2 khung 5%, từ 3 khung 10%. */
export function multiSlotDiscountPercent(slotCount: number): number {
  if (slotCount >= 3) return 10;
  if (slotCount === 2) return 5;
  return 0;
}

export type BookingQuote = {
  /** Tổng giá các khung giờ đã chọn */
  base: number;
  discountPercent: number;
  discount: number;
  services: number;
  total: number;
};

/** Tạm tính: giảm giá nhiều khung chỉ áp lên tiền phòng, dịch vụ thêm tính riêng. */
export function quoteBooking(
  room: RoomDetail,
  slots: RoomSlot[],
  serviceCounts: Record<string, number>,
): BookingQuote {
  const base = slots.reduce((sum, slot) => sum + slotPrice(room, slot), 0);
  const discountPercent = multiSlotDiscountPercent(slots.length);
  const discount = Math.round((base * discountPercent) / 100 / 1000) * 1000;
  const services = room.services.reduce(
    (sum, service) => sum + service.price * (serviceCounts[service.id] ?? 0),
    0,
  );
  return { base, discountPercent, discount, services, total: base - discount + services };
}

/** Ngày yyyy-MM-dd → "T3 17/11" */
export function slotDateLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  return `${weekdayLabel(value)} ${shortDate(value)}`;
}

/** "10:30 - 13:20" */
export function slotTimeLabel(slot: RoomSlot): string {
  return `${slot.start} - ${slot.end}`;
}

/**
 * Thời điểm bắt đầu / kết thúc (ms, giờ máy người xem) của khung `slot` ngày `date` ("YYYY-MM-DD");
 * giờ kết thúc nhỏ hơn giờ bắt đầu là khung qua đêm, kết thúc ngày hôm sau.
 */
export function slotRange(date: string, slot: RoomSlot): { startAt: number; endAt: number } {
  const [year, month, day] = date.split("-").map(Number);
  const at = (time: string, dayOffset: number) => {
    const [hour, minute] = time.split(":").map(Number);
    return new Date(year, month - 1, day + dayOffset, hour, minute).getTime();
  };
  const startAt = at(slot.start, 0);
  const endAt = at(slot.end, 0);
  return { startAt, endAt: endAt > startAt ? endAt : at(slot.end, 1) };
}

/** "tháng 10 năm 2026" */
export function reviewMonth(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return `tháng ${month} năm ${year}`;
}
