import type { RoomSlot } from "@/features/booking/room-availability";
import type {
  ExtraService,
  ReviewCategory,
  RoomAmenityId,
  RoomDetail,
  RoomReview,
} from "@/features/room/room-detail";
import { cheapestHourSlot, type Listing } from "@/features/search/listing";
import { SAMPLE_LISTINGS } from "@/features/search/sample-listings";

/**
 * Dữ liệu MẪU cho trang chi tiết phòng: mỗi chỗ ở mẫu có hai phòng dựng từ hai khuôn bên dưới.
 * Tên, mô tả, giá, đánh giá là hư cấu. Chỉ dùng khi chạy dev (xem `getRoom`).
 */

const slots = (ranges: [string, string][]): RoomSlot[] =>
  ranges.map(([start, end]) => ({ id: `${start}-${end}`, start, end }));

const SERVICES: ExtraService[] = [
  { id: "water", name: "Nước suối", price: 10_000 },
  { id: "soda", name: "Nước ngọt có ga", price: 20_000 },
  { id: "noodles", name: "Mì ly", price: 20_000 },
  { id: "energy", name: "Nước tăng lực", price: 20_000 },
  { id: "popcorn", name: "Bắp rang bơ", price: 35_000 },
  { id: "birthday", name: "Trang trí sinh nhật", price: 150_000 },
];

const REVIEWS: RoomReview[] = [
  {
    id: "r1",
    author: "Minh Thư",
    date: "2026-10-18",
    score: 10,
    comment:
      "Phòng sạch, thơm, đúng như ảnh. Máy chiếu xem Netflix rất nét, tự nhận phòng bằng mã nên rất tiện.",
  },
  {
    id: "r2",
    author: "Hoàng Long",
    date: "2026-10-05",
    score: 9,
    comment:
      "Không gian trẻ trung, nhiều góc chụp ảnh đẹp. Chủ nhà phản hồi nhanh, chỉ đường tận tình.",
  },
  {
    id: "r3",
    author: "Ngọc Anh",
    date: "2026-09-21",
    score: 9,
    comment:
      "Giường êm, máy lạnh mát. Khu vực yên tĩnh, buổi tối ra quán ăn quanh đó đi bộ vài phút là tới.",
  },
  {
    id: "r4",
    author: "Quốc Bảo",
    date: "2026-09-02",
    score: 8,
    comment:
      "Đặt 2 khung giờ được giảm thêm nên giá khá hợp lý. Phòng hơi nhỏ nhưng bố trí gọn gàng.",
  },
  {
    id: "r5",
    author: "Thảo Vy",
    date: "2026-08-14",
    score: 10,
    comment: "Trò chơi trong phòng vui lắm, nhóm mình chơi bi lắc cả buổi. Sẽ quay lại lần nữa!",
  },
  {
    id: "r6",
    author: "Đức Huy",
    date: "2026-07-30",
    score: 9,
    comment:
      "Hướng dẫn tự check-in rõ ràng, thanh toán nhanh. Phòng có tủ lạnh và ấm đun tiện lợi.",
  },
];

type Template = {
  slug: string;
  name: string;
  maxGuests: number;
  tagline: string;
  highlights: string[];
  closing: string;
  amenities: RoomAmenityId[];
  slots: RoomSlot[];
  /** Cộng thêm vào giá khung giờ của chỗ ở (VND) */
  surcharge: number;
};

const TEMPLATES: Template[] = [
  {
    slug: "pixel",
    name: "Pixel",
    maxGuests: 2,
    tagline:
      "Trẻ trung, phá cách với mảng màu sinh động, nơi nghỉ ngơi kết hợp vui chơi đầy năng lượng.",
    highlights: [
      "Không gian kết hợp màu sắc hiện đại và cách bài trí linh hoạt, thoải mái cho cả nghỉ ngơi lẫn giải trí.",
      "Giường ngủ gọn gàng, êm ái, đảm bảo giấc ngủ trọn vẹn sau những giờ vui chơi.",
      "Ghế tình yêu tạo điểm nhấn riêng tư cho căn phòng.",
      "Trò chơi giải trí: bi lắc, cờ vua, xếp gỗ, phóng phi tiêu.",
      "Gương toàn thân bắt sáng tốt, thành góc check-in ăn ảnh; có sẵn tripod để quay chụp.",
      "Máy chiếu Netflix, giá treo quần áo, tủ lạnh và ấm đun siêu tốc.",
    ],
    closing: "Đủ vui để chơi và đủ chill để ở: Pixel sẵn sàng đón bạn ngay khi bước vào.",
    amenities: [
      "projector",
      "netflix",
      "wifi",
      "loveseat",
      "sofa",
      "mirror",
      "kettle",
      "toilet",
      "aircon",
      "fridge",
      "tripod",
      "rack",
      "games",
    ],
    slots: slots([
      ["10:30", "13:20"],
      ["13:50", "16:40"],
      ["17:10", "20:00"],
      ["20:30", "23:20"],
      ["23:50", "09:50"],
    ]),
    surcharge: 0,
  },
  {
    slug: "pinky",
    name: "Pinky",
    maxGuests: 2,
    tagline: "Ngọt ngào tông hồng pastel, phòng dành cho những buổi hẹn hò lãng mạn.",
    highlights: [
      "Tông hồng pastel nhẹ nhàng, ánh đèn vàng ấm tạo cảm giác thư giãn.",
      "Bồn tắm riêng và ban công nhỏ đón gió buổi tối.",
      "Máy chiếu Netflix với sofa êm cho buổi xem phim cùng nhau.",
      "Gương toàn thân và góc chụp ảnh trang trí theo mùa.",
    ],
    closing: "Pinky phù hợp cho các cặp đôi muốn một buổi hẹn riêng tư, nhẹ nhàng.",
    amenities: [
      "projector",
      "netflix",
      "wifi",
      "sofa",
      "mirror",
      "bathtub",
      "balcony",
      "kettle",
      "toilet",
      "aircon",
      "fridge",
    ],
    slots: slots([
      ["09:30", "12:20"],
      ["12:50", "15:40"],
      ["16:10", "19:00"],
      ["19:30", "22:20"],
      ["22:50", "08:50"],
    ]),
    surcharge: 20_000,
  },
];

/** Điểm từng hạng mục quanh điểm chung của chỗ ở, tối đa 10 */
function categoryScores(listing: Listing): Record<ReviewCategory, number> {
  const around = (offset: number) => Math.min(10, Math.round((listing.rating + offset) * 10) / 10);
  return {
    cleanliness: around(0.3),
    accuracy: around(0.2),
    checkin: around(0.4),
    communication: around(0.3),
    location: around(-0.2),
    value: around(0),
  };
}

function buildRoom(listing: Listing, template: Template, index: number): RoomDetail {
  const hourPrice = cheapestHourSlot(listing)?.price ?? Math.round(listing.prices.overnight / 2);
  // Phòng thứ hai bắt đầu từ ảnh khác để hai phòng không trùng ảnh đại diện
  const photos = [...listing.photos.slice(index), ...listing.photos.slice(0, index)];
  return {
    slug: template.slug,
    name: template.name,
    listing,
    maxGuests: template.maxGuests,
    tagline: template.tagline,
    highlights: template.highlights,
    closing: template.closing,
    photos,
    amenities: template.amenities,
    services: SERVICES,
    slots: template.slots,
    slotPrice: hourPrice + template.surcharge,
    overnightPrice: listing.prices.overnight + template.surcharge,
    categoryScores: categoryScores(listing),
    reviews: REVIEWS,
  };
}

export const SAMPLE_ROOMS: RoomDetail[] = SAMPLE_LISTINGS.flatMap((listing) =>
  TEMPLATES.map((template, index) => buildRoom(listing, template, index)),
);
