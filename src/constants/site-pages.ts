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
  { path: "/san-the-thao/", changeFrequency: "daily", priority: 0.9 },
  { path: "/khu-vuc/", changeFrequency: "daily", priority: 0.8 },
  { path: "/ban-do/", changeFrequency: "daily", priority: 0.8 },
  { path: "/bang-gia/", changeFrequency: "weekly", priority: 0.7 },
  { path: "/khuyen-mai/", changeFrequency: "daily", priority: 0.7 },
  { path: "/tin-tuc/", changeFrequency: "daily", priority: 0.8 },
  { path: "/huong-dan-dat-san/", changeFrequency: "monthly", priority: 0.6 },
  { path: "/ve-chung-toi/", changeFrequency: "monthly", priority: 0.5 },
  { path: "/lien-he/", changeFrequency: "monthly", priority: 0.5 },
  { path: "/dang-ky-hop-tac/", changeFrequency: "monthly", priority: 0.5 },
  { path: "/dang-nhap/", changeFrequency: "monthly", priority: 0.3 },
  { path: "/ticket-booking/", changeFrequency: "monthly", priority: 0.3 },
];
