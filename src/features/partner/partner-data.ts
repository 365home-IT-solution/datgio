/**
 * Dữ liệu khu quản lý của đối tác: bài đăng đã đăng, lượt đặt, tin nhắn, thông tin doanh nghiệp.
 * Chưa có máy chủ nên tất cả lưu trong trình duyệt (xem `partner-store.ts`).
 * File này chỉ chứa kiểu, danh sách lựa chọn và hàm thuần.
 */
import {
  discountedPrice,
  type CustomHoliday,
  type ListingDraft,
  type TimeSlot,
  type WeekdayId,
} from "./listing-draft";

/** Ảnh chỗ ở; `url` là data URL đã thu nhỏ (lưu được trong trình duyệt). */
export type ListingPhoto = { id: string; url: string; name: string };

export const LISTING_STATUSES = [
  {
    id: "pending",
    label: "Chờ duyệt",
    description: "datgio.vn đang xác minh chỗ ở và chuẩn bị hợp đồng. Khách chưa thấy bài đăng.",
  },
  {
    id: "listed",
    label: "Đang hoạt động",
    description: "Khách tìm thấy và đặt được chỗ ở của bạn.",
  },
  {
    id: "unlisted",
    label: "Đã hủy đăng",
    description: "Bài đăng bị ẩn, khách không tìm thấy và không đặt được.",
  },
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number]["id"];

export const CHECK_IN_METHODS = [
  {
    id: "smart-lock",
    label: "Khoá thông minh",
    description: "Khách mở cửa bằng mã hoặc ứng dụng.",
  },
  { id: "keypad", label: "Bàn phím số", description: "Khách nhập mã số để mở cửa." },
  { id: "lockbox", label: "Hộp khoá", description: "Chìa khoá để trong hộp có mã." },
  { id: "host", label: "Chủ nhà đón", description: "Bạn hoặc người đại diện giao chìa khoá." },
  { id: "front-desk", label: "Lễ tân", description: "Khách nhận phòng tại quầy lễ tân." },
] as const;
export type CheckInMethodId = (typeof CHECK_IN_METHODS)[number]["id"];

export const INTERACTION_OPTIONS = [
  {
    id: "private",
    label: "Để khách tự nhiên",
    description: "Bạn chỉ liên lạc khi khách cần.",
  },
  {
    id: "available",
    label: "Sẵn sàng hỗ trợ",
    description: "Bạn ở gần và có thể gặp khách khi cần.",
  },
  {
    id: "social",
    label: "Thích giao lưu",
    description: "Bạn muốn chào đón và trò chuyện cùng khách.",
  },
] as const;
export type InteractionId = (typeof INTERACTION_OPTIONS)[number]["id"];

export const HOUSE_RULE_TOGGLES = [
  { id: "pets", label: "Cho phép mang theo thú cưng" },
  { id: "events", label: "Cho phép tổ chức sự kiện" },
  { id: "smoking", label: "Cho phép hút thuốc" },
] as const;
export type HouseRuleToggle = (typeof HOUSE_RULE_TOGGLES)[number]["id"];

/** Hướng dẫn khi khách đến: khách chỉ thấy sau khi đặt phòng. */
export type ArrivalGuide = {
  directions: string;
  checkInMethod: CheckInMethodId | null;
  checkInNote: string;
  wifiName: string;
  wifiPassword: string;
  houseManual: string;
  rules: Record<HouseRuleToggle, boolean> & { quietFrom: string; quietTo: string; extra: string };
  interaction: InteractionId | null;
};

export const EMPTY_GUIDE: ArrivalGuide = {
  directions: "",
  checkInMethod: null,
  checkInNote: "",
  wifiName: "",
  wifiPassword: "",
  houseManual: "",
  rules: {
    pets: false,
    events: false,
    smoking: false,
    quietFrom: "22:00",
    quietTo: "07:00",
    extra: "",
  },
  interaction: null,
};

export type Listing = ListingDraft & {
  id: string;
  photos: ListingPhoto[];
  status: ListingStatus;
  createdAt: string;
  /** Thời điểm 365home duyệt (sau khi ký hợp đồng); null = chưa duyệt */
  approvedAt: string | null;
  guide: ArrivalGuide;
  /** Ngày đóng phòng ("YYYY-MM-DD") hoặc khung giờ bị khoá ("YYYY-MM-DD|<id khung giờ>") */
  blocked: string[];
};

export type BookingStatus = "confirmed" | "pending" | "cancelled";
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  confirmed: "Đã xác nhận",
  pending: "Chờ xác nhận",
  cancelled: "Đã huỷ",
};

/** Lượt đặt của khách. Theo ngày: `checkIn`–`checkOut`; theo khung giờ: `checkIn` + `slotId`. */
export type Booking = {
  id: string;
  listingId: string;
  guestName: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  slotId?: string;
  total: number;
  status: BookingStatus;
};

export type Message = { id: string; from: "guest" | "host"; text: string; at: string };
export type Conversation = {
  id: string;
  listingId: string;
  guestName: string;
  messages: Message[];
  unread: number;
  /** Đã chuyển vào "Các cuộc trò chuyện cũ" */
  archived?: boolean;
};

export const BUSINESS_TYPES = [
  { id: "individual", label: "Cá nhân", description: "Bạn tự cho thuê, chưa đăng ký kinh doanh." },
  {
    id: "household",
    label: "Hộ kinh doanh",
    description: "Có giấy chứng nhận đăng ký hộ kinh doanh.",
  },
  { id: "company", label: "Doanh nghiệp", description: "Công ty có mã số doanh nghiệp." },
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number]["id"];

/**
 * Thông tin doanh nghiệp của đối tác để ký hợp đồng và nhận tiền (dùng chung cho mọi bài đăng):
 * loại hình, tên và mã số thuế (hộ kinh doanh, doanh nghiệp), người đại diện (CCCD), tài khoản nhận tiền.
 */
export type PartnerProfile = {
  businessType: BusinessType | null;
  businessName: string;
  taxCode: string;
  businessAddress: string;
  /** Người đại diện ký hợp đồng (chính chủ nếu là cá nhân) */
  fullName: string;
  idNumber: string;
  idFront: string | null;
  idBack: string | null;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
};
export const EMPTY_PROFILE: PartnerProfile = {
  businessType: null,
  businessName: "",
  taxCode: "",
  businessAddress: "",
  fullName: "",
  idNumber: "",
  idFront: null,
  idBack: null,
  bankName: "",
  bankAccount: "",
  bankHolder: "",
};

/** CCCD gồm 12 chữ số. */
export function isIdNumberValid(value: string): boolean {
  return /^\d{12}$/.test(value);
}

/** Mã số thuế: 10 chữ số, hoặc 13 chữ số dạng 10 số + "-" + 3 số (chi nhánh). */
export function isTaxCodeValid(value: string): boolean {
  return /^\d{10}(-\d{3})?$/.test(value);
}

/** Số tài khoản ngân hàng: 6–19 chữ số. */
export function isBankAccountValid(value: string): boolean {
  return /^\d{6,19}$/.test(value);
}

/** Các mục cần có, theo loại hình kinh doanh (dùng cho danh sách việc cần làm và kiểm tra đủ hồ sơ). */
export function profileChecklist(profile: PartnerProfile): { label: string; done: boolean }[] {
  const registered = profile.businessType === "household" || profile.businessType === "company";
  return [
    { label: "Loại hình kinh doanh", done: profile.businessType !== null },
    ...(registered
      ? [
          {
            label: profile.businessType === "company" ? "Tên doanh nghiệp" : "Tên hộ kinh doanh",
            done: profile.businessName.trim() !== "",
          },
          { label: "Mã số thuế", done: isTaxCodeValid(profile.taxCode) },
          { label: "Địa chỉ đăng ký kinh doanh", done: profile.businessAddress.trim() !== "" },
        ]
      : []),
    {
      label: registered ? "Người đại diện và CCCD" : "Họ tên và CCCD của bạn",
      done: isIdentityComplete(profile),
    },
    {
      label: "Tài khoản ngân hàng nhận tiền",
      done:
        profile.bankName.trim() !== "" &&
        isBankAccountValid(profile.bankAccount) &&
        profile.bankHolder.trim() !== "",
    },
  ];
}

/** Đủ thông tin CCCD của người đại diện: họ tên, số CCCD, ảnh hai mặt. */
export function isIdentityComplete(profile: PartnerProfile): boolean {
  return (
    profile.fullName.trim() !== "" &&
    isIdNumberValid(profile.idNumber) &&
    profile.idFront !== null &&
    profile.idBack !== null
  );
}

export function isProfileComplete(profile: PartnerProfile): boolean {
  return profileChecklist(profile).every((item) => item.done);
}

/* ------------------------------- Lịch -------------------------------- */

const WEEKDAY_BY_INDEX: WeekdayId[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "YYYY-MM-DD" → Date (giờ địa phương, 00:00). */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** Thứ Hai của tuần chứa `date`. */
export function startOfWeek(date: Date): Date {
  const offset = (date.getDay() + 6) % 7;
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -offset);
}

/** Các ô của lịch tháng (bắt đầu từ Thứ Hai); `null` là ô trống trước ngày 1. */
export function monthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const leading = (first.getDay() + 6) % 7;
  return [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
}

export function weekdayOf(date: Date): WeekdayId {
  return WEEKDAY_BY_INDEX[date.getDay()];
}

export function blockKey(date: string, slotId?: string): string {
  return slotId ? `${date}|${slotId}` : date;
}

/** Ngày lễ (tự tạo) chứa ngày `date`, nếu có. */
export function holidayOn(holidays: CustomHoliday[], date: string): CustomHoliday | undefined {
  return holidays.find((holiday) => holiday.from <= date && date <= holiday.to && holiday.price);
}

/** Giá một đêm theo ngày: ngày lễ > giá theo thứ > giá cơ sở. */
export function nightlyPrice(listing: ListingDraft, date: string): number | null {
  const holiday = holidayOn(listing.daily.holidays, date);
  if (holiday?.price) return holiday.price;
  return listing.daily.weekdays[weekdayOf(parseDate(date))] ?? listing.daily.base;
}

/** Giá một khung giờ trong ngày `date`, đã trừ giảm giá đang có hiệu lực (nếu có). */
export function slotPriceOn(
  listing: ListingDraft,
  slot: TimeSlot,
  date: string,
): { price: number; original: number; percent: number } | null {
  if (!slot.price) return null;
  const discount = listing.slotDiscounts[slot.id];
  const active = discount && discount.from <= date && date <= discount.to ? discount.percent : 0;
  return {
    price: active ? discountedPrice(slot.price, active) : slot.price,
    original: slot.price,
    percent: active,
  };
}

/** Rút gọn giá cho ô lịch: 350000 → "350N", 1250000 → "1,25Tr". */
export function shortPrice(value: number): string {
  if (value >= 1_000_000) {
    return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value / 1_000_000)}Tr`;
  }
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(value / 1000)}N`;
}
