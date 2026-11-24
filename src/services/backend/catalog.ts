import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { backendFetch } from "./client";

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
