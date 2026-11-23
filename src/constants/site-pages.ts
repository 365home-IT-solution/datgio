/**
 * Trang nghiệp vụ do Next.js dựng — đưa vào sitemap.
 * Khi thêm trang mới (sản phẩm, liên hệ...), thêm đường dẫn vào đây.
 * SEO của từng trang quản lý trong WordPress → "SEO trang"; nếu SEO trang đặt noindex
 * thì trang bị loại khỏi sitemap.
 */
export const sitePages: {
  path: string;
  changeFrequency?: "daily" | "weekly" | "monthly";
  priority?: number;
}[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/blog/", changeFrequency: "daily", priority: 0.8 },
  { path: "/dang-ky-hop-tac/", changeFrequency: "monthly", priority: 0.5 },
  { path: "/dang-nhap/", changeFrequency: "monthly", priority: 0.3 },
  { path: "/ticket-booking/", changeFrequency: "monthly", priority: 0.3 },
];
