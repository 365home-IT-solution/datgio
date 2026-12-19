import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { BackendError, backendFetch } from "./client";

/** Danh mục môn thể thao đang bật hiện cho khách (API công khai `GET /sport-categories`) */
export type PublicSportCategory = {
  id: number;
  name: string;
  slug: string;
  /** Ảnh (bản 400px) trên media.datgio.vn; null nếu admin chưa chọn */
  imageUrl: string | null;
};

async function fetchSportCategories(): Promise<PublicSportCategory[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("sport-categories");
  // Lỗi (backend tạm mất) ném ra ngoài để không cache danh sách rỗng
  return backendFetch<PublicSportCategory[]>("/sport-categories", { method: "GET" });
}

/**
 * Danh mục sân cho trang khách. Cache ngắn (vài phút) để admin đổi tên/ảnh/ẩn là thấy sớm; backend lỗi thì trả
 * danh sách rỗng, trang vẫn hiển thị.
 */
export async function getSportCategories(): Promise<PublicSportCategory[]> {
  try {
    return await fetchSportCategories();
  } catch {
    return [];
  }
}

/** Sân đang hiển thị trong trang danh mục (API công khai `GET /sport-categories/:slug`) */
export type PublicCourt = {
  id: number;
  name: string;
  slug: string;
  shortDescription: string | null;
  provinceName: string | null;
  wardName: string | null;
  address: string | null;
  unitCount: number;
  /** Giá thấp nhất ở cột "Cố định"; null khi chưa có giá */
  priceFrom: number | null;
  /** Đang có khuyến mãi giảm giá hiệu lực */
  hasPromotion?: boolean;
  coverUrl: string | null;
  latitude?: number | null;
  longitude?: number | null;
  category?: { id: number; name: string };
};

export type SportCategoryPage = PublicSportCategory & {
  description: string | null;
  courts: PublicCourt[];
};

/**
 * Danh mục kèm sân của nó theo slug; `null` nếu không có hoặc đã ẩn (kết quả ổn định nên được cache). Lỗi khác
 * (backend tạm mất) ném ra để không cache và trang báo lỗi chứ không báo 404 nhầm.
 */
export async function getSportCategory(slug: string): Promise<SportCategoryPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("sport-categories");
  try {
    return await backendFetch<SportCategoryPage>(`/sport-categories/${encodeURIComponent(slug)}`, {
      method: "GET",
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  }
}

/** Khu vực (tỉnh/thành, phường/xã) có sân đang hiển thị (API công khai `GET /public/areas`) */
export type PublicArea = {
  slug: string;
  name: string;
  kind: "province" | "ward";
  /** Tỉnh/thành chứa phường/xã; null với tỉnh/thành */
  provinceName: string | null;
  courtCount: number;
};

export type PublicAreaPage = PublicArea & { courts: PublicCourt[] };

/** Khung giờ của một sân chơi kèm giá của cả khung (như `room_time_slots` của 365sport) */
export type PublicSlot = {
  id: number;
  startMinute: number;
  endMinute: number;
  label: string | null;
  price: number;
};

/** Chi tiết sân cho khách (API công khai `GET /public/courts/:slug`) */
export type PublicCourtDetail = {
  id: number;
  name: string;
  slug: string;
  category: { id: number; name: string };
  shortDescription: string | null;
  description: string | null;
  provinceName: string | null;
  wardName: string | null;
  address: string | null;
  wifi: string | null;
  hotline: string | null;
  mapUrl: string | null;
  video: { url: string; ratio: string | null; title: string | null } | null;
  latitude: number | null;
  longitude: number | null;
  priceFrom: number | null;
  units: { id: number; name: string; slots: PublicSlot[] }[];
  /** Mốc hoàn tiền khi huỷ; null = dùng mức mặc định của hệ thống */
  cancellationTiers: { hoursBefore: number; refundPercent: number }[] | null;
  photos: {
    id: number;
    urls: { large: string | null; medium: string | null; thumb: string | null };
    altText: string | null;
  }[];
  amenities: { id: number; name: string }[];
  services: {
    id: number;
    name: string;
    unit: string | null;
    price: number;
    /** Dịch vụ cho thuê vật tư trong kho */
    rental?: boolean;
    /** Số còn cho thuê (chỉ khi `rental`) */
    stock?: number | null;
  }[];
  updatedAt: string | null;
};

export type PublicPricingCourt = {
  id: number;
  name: string;
  slug: string;
  category: { id: number; name: string };
  provinceName: string | null;
  units: { id: number; name: string; slots: PublicSlot[] }[];
};

export type PublicPromotion = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  type: "percentage" | "fixed";
  value: number;
  minOrderValue: number | null;
  maxDiscount: number | null;
  startAt: string;
  endAt: string | null;
  /** Tên sân khi mã chỉ áp cho một sân; null là mọi sân */
  courtName: string | null;
  /** Mã sân khi mã chỉ áp cho một sân; null là mọi sân */
  courtId: number | null;
};

/**
 * Mã các sân còn khung giờ trống trong khoảng giờ của một ngày (API công khai `GET /courts/available`). Không cache vì
 * phải đúng lúc khách tìm; backend lỗi thì trả null để trang báo không lọc được thay vì hiện danh sách rỗng.
 */
export async function getAvailableCourtIds(filter: {
  date: string;
  timeFrom: string;
  timeTo: string;
}): Promise<number[] | null> {
  try {
    const query = new URLSearchParams(filter).toString();
    const result = await backendFetch<{ courtIds: number[] }>(`/courts/available?${query}`, {
      method: "GET",
    });
    return result.courtIds;
  } catch {
    return null;
  }
}

/** Khu vực có sân; backend lỗi thì trả rỗng để trang vẫn hiển thị */
export async function getAreas(): Promise<PublicArea[]> {
  try {
    return await fetchAreas();
  } catch {
    return [];
  }
}

async function fetchAreas(): Promise<PublicArea[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("areas");
  return backendFetch<PublicArea[]>("/public/areas", { method: "GET" });
}

/** Một khu vực kèm sân theo slug; `null` nếu không có (lỗi khác ném ra để không cache nhầm) */
export async function getArea(slug: string): Promise<PublicAreaPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("areas");
  try {
    return await backendFetch<PublicAreaPage>(`/public/areas/${encodeURIComponent(slug)}`, {
      method: "GET",
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  }
}

/** Chi tiết sân theo slug; `null` nếu không có hoặc đã ẩn */
export async function getPublicCourt(slug: string): Promise<PublicCourtDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("courts");
  try {
    return await backendFetch<PublicCourtDetail>(`/public/courts/${encodeURIComponent(slug)}`, {
      method: "GET",
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  }
}

/** Mọi sân đang hiển thị có bảng giá; backend lỗi thì trả rỗng */
export async function getPublicPricing(): Promise<PublicPricingCourt[]> {
  try {
    return await fetchPricing();
  } catch {
    return [];
  }
}

async function fetchPricing(): Promise<PublicPricingCourt[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("courts");
  return backendFetch<PublicPricingCourt[]>("/public/pricing", { method: "GET" });
}

/** Mã khuyến mãi công khai đang chạy; backend lỗi thì trả rỗng */
export async function getPublicPromotions(): Promise<PublicPromotion[]> {
  try {
    return await fetchPromotions();
  } catch {
    return [];
  }
}

async function fetchPromotions(): Promise<PublicPromotion[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("promotions");
  return backendFetch<PublicPromotion[]>("/public/promotions", { method: "GET" });
}

/** Slug mọi sân đang hiển thị (để prerender trang chi tiết lúc build); backend lỗi thì trả rỗng */
export async function getAllCourtSlugs(): Promise<string[]> {
  const categories = await getSportCategories();
  const pages = await Promise.all(
    categories.map((item) => getSportCategory(item.slug).catch(() => null)),
  );
  return pages.flatMap((page) => page?.courts.map((court) => court.slug) ?? []);
}

/** Kênh liên hệ công khai (API `GET /public/contact`); chưa cấu hình hoặc backend lỗi thì mọi trường là null */
export type PublicContact = {
  phone: string | null;
  zaloLink: string | null;
  messengerLink: string | null;
  /** Mã biểu mẫu liên hệ (Cài đặt > Thương hiệu); null là không hiện biểu mẫu */
  formId?: number | null;
};

export async function getPublicContact(): Promise<PublicContact> {
  try {
    return await fetchContact();
  } catch {
    return { phone: null, zaloLink: null, messengerLink: null };
  }
}

async function fetchContact(): Promise<PublicContact> {
  "use cache";
  cacheLife("minutes");
  cacheTag("contact");
  return backendFetch<PublicContact>("/public/contact", { method: "GET" });
}
