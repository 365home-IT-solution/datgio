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
  coverUrl: string | null;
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
