/**
 * Bản nháp chỗ ở do đối tác tự đăng theo từng bước. Đăng xong 365home mới liên hệ ký hợp đồng.
 * File này chỉ chứa kiểu, danh sách lựa chọn và hàm thuần (dùng được ở cả server lẫn client).
 */

/** Loại hình lưu trú 365home nhận đăng; `image` là ảnh minh hoạ trong `public/icons/` (1024×1024). */
export const PROPERTY_TYPES = [
  {
    id: "homestay",
    label: "Homestay",
    description: "Nhà ở có chủ, không gian ấm cúng như ở nhà.",
    image: "/icons/homestay.webp",
  },
  {
    id: "hotel",
    label: "Khách sạn",
    description: "Nhiều phòng, có lễ tân và dịch vụ cho khách.",
    image: "/icons/hotel.webp",
  },
  {
    id: "minihouse",
    label: "Minihouse",
    description: "Nhà nhỏ gọn, riêng tư, có hiên và sân vườn.",
    image: "/icons/minihouse.webp",
  },
  {
    id: "villa",
    label: "Villa",
    description: "Biệt thự rộng rãi, thường có hồ bơi và sân vườn.",
    image: "/icons/villa.webp",
  },
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number]["id"];

/** Hộp thoại "+" ở khu quản lý chỉ cho chọn hai loại này; trình đăng chỗ ở có đủ bốn loại. */
export const QUICK_PROPERTY_TYPES = PROPERTY_TYPES.filter(
  (type) => type.id === "homestay" || type.id === "hotel",
);

export const PLACE_TYPES = [
  {
    id: "entire",
    label: "Nguyên căn",
    description: "Khách được sử dụng riêng toàn bộ chỗ ở.",
  },
  {
    id: "room",
    label: "Một phòng",
    description: "Khách có phòng riêng, dùng chung một số khu vực với người khác.",
  },
] as const;
export type PlaceType = (typeof PLACE_TYPES)[number]["id"];

export const AMENITY_GROUPS = [
  {
    title: "Tiện nghi cơ bản",
    items: [
      { id: "heating", label: "Hệ thống sưởi" },
      { id: "washer", label: "Máy giặt" },
      { id: "dryer", label: "Máy sấy quần áo" },
      { id: "kitchen", label: "Nhà bếp" },
      { id: "hot-water", label: "Nước nóng" },
      { id: "tv", label: "TV" },
      {
        id: "essentials",
        label: "Tiện nghi thiết yếu",
        hint: "Khăn tắm, ga trải giường, xà phòng và giấy vệ sinh",
      },
      { id: "fridge", label: "Tủ lạnh" },
      { id: "wifi", label: "Wi-Fi" },
      { id: "air-conditioning", label: "Điều hòa nhiệt độ" },
    ],
  },
  {
    title: "Phổ biến",
    items: [
      { id: "iron", label: "Bàn là" },
      { id: "shampoo", label: "Dầu gội đầu" },
      { id: "coffee-maker", label: "Máy pha cà phê" },
      { id: "kettle", label: "Ấm đun nước siêu tốc" },
      { id: "hair-dryer", label: "Máy sấy tóc" },
      { id: "hangers", label: "Móc treo quần áo" },
      { id: "cookware", label: "Đồ nấu ăn cơ bản", hint: "Nồi chảo, dầu ăn, muối và tiêu" },
    ],
  },
  {
    title: "Phòng ngủ và phòng tắm",
    items: [
      { id: "single-bed", label: "Giường đơn" },
      { id: "double-bed", label: "Giường đôi" },
      { id: "toilet", label: "Bồn cầu" },
      { id: "mirror", label: "Gương" },
      { id: "sofa", label: "Sofa" },
      { id: "love-seat", label: "Ghế tình yêu" },
    ],
  },
  {
    title: "Tiện nghi nổi bật",
    items: [
      { id: "pool", label: "Bể bơi" },
      { id: "bathtub", label: "Bồn tắm nước nóng" },
      { id: "parking", label: "Chỗ đỗ xe miễn phí trong khuôn viên" },
      { id: "workspace", label: "Không gian riêng để làm việc" },
      { id: "gym", label: "Phòng gym" },
      { id: "ev-charger", label: "Trạm sạc xe điện" },
      { id: "balcony", label: "Ban công" },
      { id: "projector", label: "Máy chiếu" },
      { id: "bbq", label: "Bếp nướng BBQ" },
    ],
  },
  {
    title: "Giải trí",
    items: [
      { id: "netflix", label: "Netflix" },
      { id: "punching-bag", label: "Bao cát" },
      { id: "foosball", label: "Bàn bóng đá" },
      { id: "darts", label: "Ném phi tiêu" },
    ],
  },
  {
    title: "Dịch vụ và đồ tiện lợi",
    items: [
      { id: "motorbike-rental", label: "Cho thuê xe máy" },
      { id: "instant-noodles", label: "Mì ly" },
      { id: "soft-drink", label: "Nước ngọt" },
      { id: "bottled-water", label: "Nước suối" },
      { id: "snacks", label: "Snack" },
    ],
  },
  {
    title: "Vị trí",
    items: [
      { id: "beach-access", label: "Lối ra bãi biển" },
      { id: "waterfront", label: "Ven biển" },
    ],
  },
] as const;
export type AmenityId = (typeof AMENITY_GROUPS)[number]["items"][number]["id"];

/** Mã tiện nghi còn hợp lệ, dùng để loại mã cũ khỏi bản nháp đã lưu */
export const AMENITY_IDS: ReadonlySet<string> = new Set(
  AMENITY_GROUPS.flatMap((group) => group.items.map((item) => item.id)),
);

export const MIN_PHOTOS = 5;

export const TITLE_MAX = 50;
export const DESCRIPTION_MAX = 500;
export const MAX_HIGHLIGHTS = 2;

export const HIGHLIGHTS = [
  { id: "peaceful", label: "Yên bình", phrase: "yên bình" },
  { id: "unique", label: "Độc đáo", phrase: "độc đáo" },
  { id: "family", label: "Phù hợp cho gia đình", phrase: "phù hợp cho gia đình" },
  { id: "stylish", label: "Phong cách", phrase: "đầy phong cách" },
  { id: "central", label: "Vị trí trung tâm", phrase: "nằm tại vị trí trung tâm" },
  { id: "spacious", label: "Rộng rãi", phrase: "rộng rãi" },
] as const;
export type HighlightId = (typeof HIGHLIGHTS)[number]["id"];

/** Câu mô tả gợi ý từ các điểm nổi bật (đối tác sửa lại tuỳ ý). */
export function suggestDescription(highlights: readonly HighlightId[]): string {
  const phrases = HIGHLIGHTS.filter((item) => highlights.includes(item.id)).map(
    (item) => item.phrase,
  );
  if (phrases.length === 0) return "";
  return `Mọi thứ đều trở nên đơn giản tại chỗ ở ${phrases.join(" và ")} này.`;
}

export const PRICING_MODES = [
  {
    id: "hourly",
    label: "Theo khung giờ",
    description: "Chia ngày thành các khung giờ (tối đa 5), mỗi khung một giá.",
  },
  {
    id: "daily",
    label: "Theo ngày",
    description: "Một giá cơ sở mỗi đêm, có thể đặt giá riêng theo thứ và ngày lễ.",
  },
] as const;
export type PricingMode = (typeof PRICING_MODES)[number]["id"];

export const MAX_TIME_SLOTS = 5;

export type TimeSlot = {
  id: string;
  name: string;
  /** "HH:MM"; `end` nhỏ hơn `start` nghĩa là qua đêm */
  start: string;
  end: string;
  price: number | null;
};

/** Khung giờ gợi ý để đối tác chọn nhanh. */
export const TIME_SLOT_PRESETS: Omit<TimeSlot, "id" | "price">[] = [
  { name: "Buổi sáng", start: "08:00", end: "12:00" },
  { name: "Buổi chiều", start: "13:00", end: "17:00" },
  { name: "Buổi tối", start: "18:00", end: "22:00" },
  { name: "Qua đêm", start: "21:00", end: "09:00" },
  { name: "Cả ngày", start: "09:00", end: "21:00" },
];

export const WEEKDAYS = [
  { id: "mon", label: "Thứ Hai", short: "T2" },
  { id: "tue", label: "Thứ Ba", short: "T3" },
  { id: "wed", label: "Thứ Tư", short: "T4" },
  { id: "thu", label: "Thứ Năm", short: "T5" },
  { id: "fri", label: "Thứ Sáu", short: "T6" },
  { id: "sat", label: "Thứ Bảy", short: "T7" },
  { id: "sun", label: "Chủ nhật", short: "CN" },
] as const;
export type WeekdayId = (typeof WEEKDAYS)[number]["id"];
export const ALL_WEEKDAYS: WeekdayId[] = WEEKDAYS.map((day) => day.id);

/** Ngày lễ do đối tác tự tạo: tên, thời gian áp dụng (ngày "YYYY-MM-DD") và giá mỗi đêm. */
export type CustomHoliday = {
  id: string;
  name: string;
  from: string;
  to: string;
  price: number | null;
};
export const MAX_HOLIDAYS = 20;

export type DailyPricing = {
  /** Giá mỗi đêm áp dụng khi không có giá riêng */
  base: number | null;
  /** Giá riêng theo thứ; không có = dùng giá cơ sở */
  weekdays: Partial<Record<WeekdayId, number>>;
  holidays: CustomHoliday[];
  /** Giờ nhận phòng và giờ trả phòng ("HH:MM") */
  checkIn: string;
  checkOut: string;
};

/** Ưu đãi khi tính giá theo ngày. */
export const DISCOUNTS = [
  {
    id: "new-listing",
    label: "Ưu đãi bài đăng mới",
    description: "Giảm cho 3 lượt đặt đầu tiên để sớm có đánh giá.",
    suggested: 20,
  },
  {
    id: "last-minute",
    label: "Đặt phút chót",
    description: "Giảm khi khách đặt trong vòng 24 giờ trước giờ nhận phòng.",
    suggested: 10,
  },
  {
    id: "early-bird",
    label: "Đặt sớm",
    description: "Giảm khi khách đặt trước ít nhất 14 ngày.",
    suggested: 5,
  },
  {
    id: "weekly",
    label: "Theo tuần",
    description: "Giảm cho đặt phòng từ 7 đêm trở lên.",
    suggested: 10,
  },
  {
    id: "monthly",
    label: "Theo tháng",
    description: "Giảm cho đặt phòng từ 28 đêm trở lên.",
    suggested: 20,
  },
] as const;
export type DiscountId = (typeof DISCOUNTS)[number]["id"];
export const MAX_DISCOUNT_PERCENT = 90;

/** Giảm giá cho một khung giờ trong một khoảng thời gian (ngày dạng "YYYY-MM-DD"). */
export type SlotDiscount = { percent: number; from: string; to: string };

/** Ưu đãi theo ngày: mức giảm, thời hạn và áp dụng vào thứ nào, ngày lễ nào (rỗng = không áp dụng). */
export type StayDiscount = SlotDiscount & {
  weekdays: WeekdayId[];
  /** `CustomHoliday.id` được áp dụng; rỗng = không áp dụng vào ngày lễ */
  holidays: string[];
};
export const SUGGESTED_SLOT_DISCOUNT = 10;
/** Thời hạn mặc định khi bật giảm giá cho một khung giờ. */
export const DEFAULT_DISCOUNT_DAYS = 30;

export const SAFETY_ITEMS = [
  { id: "outdoor-camera", label: "Có camera an ninh ngoài nhà" },
  { id: "noise-monitor", label: "Có máy đo độ ồn" },
  { id: "weapons", label: "Có vũ khí tại chỗ ở" },
  { id: "pets-onsite", label: "Có vật nuôi tại chỗ ở" },
] as const;
export type SafetyId = (typeof SAFETY_ITEMS)[number]["id"];

export type DraftAddress = {
  /** Căn hộ, tầng... (không bắt buộc) */
  unit: string;
  /** Tên toà nhà / tên chỗ ở (không bắt buộc) */
  building: string;
  street: string;
  ward: string;
  province: string;
  postalCode: string;
};

export const EMPTY_ADDRESS: DraftAddress = {
  unit: "",
  building: "",
  street: "",
  ward: "",
  province: "",
  postalCode: "",
};

export type BasicCounts = { guests: number; bedrooms: number; beds: number; bathrooms: number };

export const BASIC_COUNTERS: { id: keyof BasicCounts; label: string; min: number; max: number }[] =
  [
    { id: "guests", label: "Khách", min: 1, max: 30 },
    { id: "bedrooms", label: "Phòng ngủ", min: 0, max: 30 },
    { id: "beds", label: "Giường", min: 1, max: 50 },
    { id: "bathrooms", label: "Phòng tắm", min: 0, max: 30 },
  ];

export type ListingDraft = {
  address: DraftAddress;
  /** [vĩ độ, kinh độ]; null = chưa ghim */
  position: [number, number] | null;
  /** true: hiện vị trí chính xác; false: chỉ hiện khu vực gần đúng trước khi khách đặt */
  exactLocation: boolean;
  propertyType: PropertyType | null;
  placeType: PlaceType | null;
  basics: BasicCounts;
  amenities: AmenityId[];
  title: string;
  highlights: HighlightId[];
  description: string;
  pricingMode: PricingMode | null;
  timeSlots: TimeSlot[];
  daily: DailyPricing;
  /** Giá theo ngày: các ưu đãi đang bật */
  discounts: Partial<Record<DiscountId, StayDiscount>>;
  /** Giá theo khung giờ: giảm giá của từng khung (khoá = `TimeSlot.id`) */
  slotDiscounts: Record<string, SlotDiscount>;
  safety: SafetyId[];
};

export const EMPTY_DRAFT: ListingDraft = {
  address: EMPTY_ADDRESS,
  position: null,
  exactLocation: false,
  propertyType: null,
  placeType: null,
  basics: { guests: 2, bedrooms: 1, beds: 1, bathrooms: 1 },
  amenities: [],
  title: "",
  highlights: [],
  description: "",
  pricingMode: null,
  timeSlots: [],
  daily: { base: null, weekdays: {}, holidays: [], checkIn: "14:00", checkOut: "12:00" },
  discounts: {},
  slotDiscounts: {},
  safety: [],
};

/** Lấy riêng phần dữ liệu bản nháp (để lưu vào localStorage). */
export function pickDraft(state: ListingDraft): ListingDraft {
  const keys = Object.keys(EMPTY_DRAFT) as (keyof ListingDraft)[];
  return Object.fromEntries(keys.map((key) => [key, state[key]])) as ListingDraft;
}

/** Khung giờ hợp lệ: có tên, giờ bắt đầu khác giờ kết thúc và có giá. */
export function isTimeSlotValid(slot: TimeSlot): boolean {
  return (
    slot.name.trim() !== "" &&
    slot.start !== "" &&
    slot.end !== "" &&
    slot.start !== slot.end &&
    (slot.price ?? 0) > 0
  );
}

/** Đã đủ thông tin giá theo cách tính đã chọn. */
export function isPricingComplete(draft: ListingDraft): boolean {
  if (draft.pricingMode === "hourly") {
    return draft.timeSlots.length > 0 && draft.timeSlots.every(isTimeSlotValid);
  }
  if (draft.pricingMode === "daily") {
    return (
      (draft.daily.base ?? 0) > 0 &&
      draft.daily.checkIn !== "" &&
      draft.daily.checkOut !== "" &&
      draft.daily.holidays.every(isHolidayValid)
    );
  }
  return false;
}

/** Thời hạn hợp lệ: có cả hai ngày và ngày kết thúc không trước ngày bắt đầu. */
export function isDateRangeValid(range: { from: string; to: string }): boolean {
  return range.from !== "" && range.to !== "" && range.to >= range.from;
}

/** Ngày lễ hợp lệ: có tên, thời gian áp dụng và giá. */
export function isHolidayValid(holiday: CustomHoliday): boolean {
  return holiday.name.trim() !== "" && isDateRangeValid(holiday) && (holiday.price ?? 0) > 0;
}

/** Giảm giá khung giờ hợp lệ: 1–90%, có ngày bắt đầu, ngày kết thúc không trước ngày bắt đầu. */
export function isSlotDiscountValid(discount: SlotDiscount): boolean {
  return (
    discount.percent > 0 && discount.percent <= MAX_DISCOUNT_PERCENT && isDateRangeValid(discount)
  );
}

/** Ưu đãi theo ngày hợp lệ: như giảm giá khung giờ, và phải áp dụng vào ít nhất một thứ hoặc ngày lễ. */
export function isStayDiscountValid(discount: StayDiscount): boolean {
  return isSlotDiscountValid(discount) && discount.weekdays.length + discount.holidays.length > 0;
}

/** Các ưu đãi của cách tính giá đang chọn đều hợp lệ (không bật ưu đãi nào cũng được). */
export function areDiscountsValid(draft: ListingDraft): boolean {
  if (draft.pricingMode === "hourly") {
    return draft.timeSlots.every((slot) => {
      const discount = draft.slotDiscounts[slot.id];
      return !discount || isSlotDiscountValid(discount);
    });
  }
  return Object.values(draft.discounts).every(
    (discount) => !discount || isStayDiscountValid(discount),
  );
}

/** Ngày địa phương dạng "YYYY-MM-DD" (giá trị của `<input type="date">`). */
export function toDateValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-11-13" → "13/11/2026". */
export function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

export function discountedPrice(price: number, percent: number): number {
  return Math.round((price * (100 - percent)) / 100);
}

export function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}

/** Địa chỉ một dòng, dùng để hiển thị và tra toạ độ. */
export function formatAddress(address: DraftAddress, withCountry = true): string {
  return [
    address.building,
    address.unit,
    address.street,
    address.ward,
    address.province,
    withCountry ? "Việt Nam" : "",
  ]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}

/** Đủ thông tin tối thiểu để xác định chỗ ở: đường, phường/xã, tỉnh/thành. */
export function isAddressComplete(address: DraftAddress): boolean {
  return [address.street, address.ward, address.province].every((part) => part.trim() !== "");
}

/** Các màn hình theo thứ tự. `phase` = phần trên thanh tiến độ (0 = chưa vào phần nào). */
export const STEPS = [
  { id: "login", phase: 0 },
  { id: "welcome", phase: 0 },
  { id: "start", phase: 0 },
  { id: "step1-intro", phase: 1 },
  { id: "property-type", phase: 1 },
  { id: "place-type", phase: 1 },
  { id: "pin", phase: 1 },
  { id: "location-display", phase: 1 },
  { id: "basics", phase: 1 },
  { id: "step2-intro", phase: 2 },
  { id: "amenities", phase: 2 },
  { id: "photos", phase: 2 },
  { id: "title", phase: 2 },
  { id: "highlights", phase: 2 },
  { id: "description", phase: 2 },
  { id: "step3-intro", phase: 3 },
  { id: "pricing-mode", phase: 3 },
  { id: "pricing", phase: 3 },
  { id: "discounts", phase: 3 },
  { id: "safety", phase: 3 },
  { id: "review", phase: 3 },
] as const;
export type StepId = (typeof STEPS)[number]["id"];
export const PHASE_COUNT = 3;

/** Tỉ lệ hoàn thành (0–1) của từng phần trên thanh tiến độ khi đang ở `step`. */
export function phaseProgress(step: StepId): number[] {
  const index = STEPS.findIndex((item) => item.id === step);
  const current = STEPS[index];
  return Array.from({ length: PHASE_COUNT }, (_, i) => {
    const phase = i + 1;
    if (current.phase > phase) return 1;
    if (current.phase < phase) return 0;
    const inPhase = STEPS.filter((item) => item.phase === phase);
    const position = inPhase.findIndex((item) => item.id === step);
    return position / inPhase.length;
  });
}
