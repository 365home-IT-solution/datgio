import { findLocation } from "@/constants/locations";
import { routes } from "@/constants/routes";

/**
 * Tiêu chí tìm chỗ ở và cách ghi/đọc chúng trên URL. Module thuần (không React, không DOM).
 *
 * URL giữ đúng định dạng của 365home.vn hiện tại để liên kết cũ và backend dùng chung:
 *   /s/<khu-vực>/?type=&adults=&children=&infants=&checkin=dd/MM/yyyy HH:00&checkout=dd/MM/yyyy HH:00
 *     &time_type=slot&date=yyyy-MM-dd&time_from=HH:00&time_to=HH:00   (theo giờ / qua đêm)
 *     &buoi=1|2                                                        (2 = theo ngày)
 *     &overnight=1                                                     (qua đêm)
 */

export type BookingMode = "hour" | "overnight" | "day";

export const ROOM_TYPES = [
  { value: "all", label: "Tất cả" },
  { value: "homestay", label: "Homestay" },
  { value: "mini_house", label: "Mini House" },
  { value: "hotel", label: "Khách sạn" },
  { value: "villa", label: "Villa" },
  { value: "motel", label: "Nhà nghỉ" },
  { value: "apartment", label: "Căn hộ" },
  { value: "tower", label: "Tòa nhà" },
] as const;

export type RoomType = (typeof ROOM_TYPES)[number]["value"];

export type SearchCriteria = {
  mode: BookingMode;
  /** Rỗng = mọi khu vực */
  locationSlug: string;
  checkIn: Date | null;
  /** Chỉ khác `checkIn` ở hình thức theo ngày */
  checkOut: Date | null;
  adults: number;
  children: number;
  infants: number;
  roomType: RoomType;
};

/** Số tối đa mỗi nhóm khách (người lớn, trẻ em, em bé). */
export const MAX_GUESTS = 10;
/** Theo ngày: nhận phòng 14h, trả phòng 12h. */
const DAY_CHECK_IN_HOUR = 14;
const DAY_CHECK_OUT_HOUR = 12;
/** Theo giờ / qua đêm: người dùng không chọn giờ, URL vẫn cần giờ nên dùng khung mặc định. */
const SLOT_CHECK_IN_HOUR = 14;
const SLOT_CHECK_OUT_HOUR = 16;

export const DEFAULT_CRITERIA: SearchCriteria = {
  mode: "hour",
  locationSlug: "",
  checkIn: null,
  checkOut: null,
  adults: 0,
  children: 0,
  infants: 0,
  roomType: "all",
};

const pad = (value: number) => String(value).padStart(2, "0");
const hourText = (hour: number) => `${pad(hour)}:00`;

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isSameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** dd/MM/yyyy */
function formatDate(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** Ngày trả phòng hiệu lực: theo ngày thì tối thiểu một đêm; hình thức khác trả trong ngày nhận. */
function effectiveCheckOut(criteria: SearchCriteria): Date | null {
  if (!criteria.checkIn) return null;
  if (criteria.mode !== "day") return criteria.checkIn;
  const { checkIn, checkOut } = criteria;
  return checkOut && startOfDay(checkOut) > startOfDay(checkIn) ? checkOut : addDays(checkIn, 1);
}

export function buildSearchUrl(criteria: SearchCriteria): string {
  const params = new URLSearchParams();
  const isDay = criteria.mode === "day";
  if (criteria.roomType !== "all") params.set("type", criteria.roomType);
  if (criteria.adults) params.set("adults", String(criteria.adults));
  if (criteria.children) params.set("children", String(criteria.children));
  if (criteria.infants) params.set("infants", String(criteria.infants));

  const checkOut = effectiveCheckOut(criteria);
  if (criteria.checkIn && checkOut) {
    const { checkIn } = criteria;
    const inHour = isDay ? DAY_CHECK_IN_HOUR : SLOT_CHECK_IN_HOUR;
    const outHour = isDay ? DAY_CHECK_OUT_HOUR : SLOT_CHECK_OUT_HOUR;
    params.set("checkin", `${formatDate(checkIn)} ${hourText(inHour)}`);
    params.set("checkout", `${formatDate(checkOut)} ${hourText(outHour)}`);
    if (!isDay) {
      params.set("time_type", "slot");
      params.set(
        "date",
        `${checkIn.getFullYear()}-${pad(checkIn.getMonth() + 1)}-${pad(checkIn.getDate())}`,
      );
      params.set("time_from", hourText(inHour));
      params.set("time_to", hourText(outHour));
    }
  }
  params.set("buoi", isDay ? "2" : "1");
  if (criteria.mode === "overnight") params.set("overnight", "1");

  return `${routes.search(criteria.locationSlug)}?${params.toString()}`;
}

const DATE_TIME = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/;

/** Lấy phần ngày của `dd/MM/yyyy HH:mm`; giờ chỉ được kiểm tra hợp lệ rồi bỏ qua. */
function parseDate(value: string | undefined): Date | null {
  const match = value?.match(DATE_TIME);
  if (!match) return null;
  const [, day, month, year, hour] = match.map(Number);
  const date = new Date(year, month - 1, day);
  // Loại ngày không tồn tại (vd 31/02) mà Date tự cộng dồn sang tháng sau
  if (date.getMonth() !== month - 1 || date.getDate() !== day || hour > 23) return null;
  return date;
}

/** Đọc tiêu chí từ URL trang tìm kiếm. Giá trị thiếu hoặc sai trả về mặc định. */
export function parseSearchCriteria(
  locationSlug: string,
  query: Record<string, string | undefined>,
): SearchCriteria {
  const mode: BookingMode =
    query.buoi === "2" ? "day" : query.overnight === "1" ? "overnight" : "hour";
  const checkIn = parseDate(query.checkin);
  const checkOut = parseDate(query.checkout);
  const roomType = ROOM_TYPES.find((type) => type.value === query.type)?.value ?? "all";
  const count = (value: string | undefined) => {
    const number = Number(value);
    return Number.isInteger(number) && number >= 1 && number <= MAX_GUESTS ? number : 0;
  };

  return {
    mode,
    locationSlug: findLocation(locationSlug) ? locationSlug : "",
    checkIn,
    checkOut: checkIn ? (checkOut ?? checkIn) : null,
    adults: count(query.adults),
    children: count(query.children),
    infants: count(query.infants),
    roomType,
  };
}

/* ------------------------------------------------------------------ */
/* Nhãn hiển thị                                                       */
/* ------------------------------------------------------------------ */

const shortDate = (date: Date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;

export function locationLabel(criteria: SearchCriteria): string | null {
  return findLocation(criteria.locationSlug)?.name ?? null;
}

/** Tóm tắt thời gian, vd "12/11" hoặc "12/11 – 14/11". */
export function dateSummary(criteria: SearchCriteria): string | null {
  const checkOut = effectiveCheckOut(criteria);
  if (!criteria.checkIn || !checkOut) return null;
  if (criteria.mode === "day") return `${shortDate(criteria.checkIn)} – ${shortDate(checkOut)}`;
  return shortDate(criteria.checkIn);
}

export function guestsLabel(criteria: SearchCriteria): string | null {
  const parts: string[] = [];
  const guests = criteria.adults + criteria.children;
  if (guests) parts.push(`${guests} khách`);
  if (criteria.infants) parts.push(`${criteria.infants} em bé`);
  if (criteria.roomType !== "all") {
    const type = ROOM_TYPES.find((item) => item.value === criteria.roomType);
    if (type) parts.push(type.label);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}
