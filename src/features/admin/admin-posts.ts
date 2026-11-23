import "server-only";
import type { AuditRow } from "@/features/seo/seo-report";
import { getPosts } from "@/services/wordpress/api";
import { featuredImage, type FeaturedImage } from "@/services/wordpress/format";

/** Bài trong danh sách admin: kết quả chấm SEO + ảnh đại diện (ảnh thu nhỏ như danh sách của Airbnb) */
export type AdminPostRow = AuditRow & { image: FeaturedImage | null };

/** Gắn ảnh đại diện vào kết quả chấm SEO (cùng 30 bài mới nhất, lấy qua cache của `getPosts`). */
export async function withPostImages(rows: AuditRow[]): Promise<AdminPostRow[]> {
  const { items } = await getPosts({ perPage: 30 }).catch(() => ({ items: [] }));
  const images = new Map(items.map((post) => [post.id, featuredImage(post)]));
  return rows.map((row) => ({ ...row, image: images.get(row.id) ?? null }));
}
