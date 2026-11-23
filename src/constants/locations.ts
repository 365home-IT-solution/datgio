/**
 * Khu vực có chỗ ở — `slug` là phần đường dẫn của trang tìm kiếm (`/s/<slug>/`).
 * Tạm ghi cứng theo 365home.vn hiện tại; thay bằng dữ liệu từ backend khi có API.
 */
export const LOCATIONS = [
  { slug: "can-tho", name: "Thành phố Cần Thơ" },
  { slug: "tinh-lam-dong", name: "Tỉnh Lâm Đồng" },
] as const;

export function findLocation(slug: string) {
  return LOCATIONS.find((location) => location.slug === slug) ?? null;
}
