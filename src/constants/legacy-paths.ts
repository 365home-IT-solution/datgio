/**
 * URL tiếng Việt đã có trên 365home.vn (giữ nguyên để không hỏng link cũ / SEO) → thư mục route tiếng
 * Anh trong `src/app/`. `next.config.ts` sinh từ danh sách này:
 * - rewrite: khách vào URL tiếng Việt, Next lấy trang ở thư mục tiếng Anh (thanh địa chỉ không đổi);
 * - redirect 308: ai vào thẳng đường dẫn thư mục tiếng Anh được đưa về URL tiếng Việt (một URL duy nhất).
 *
 * `nested: true`: cả các đường dẫn con (vd `/san-the-thao/bong-da` ↔ `/sports/bong-da`) được ánh xạ như vậy.
 *
 * Được `next.config.ts` import (chạy trước khi Next khởi động) nên KHÔNG import alias "@/" hay
 * module server-only. Đường dẫn viết không có "/" cuối; `trailingSlash` của Next tự thêm.
 */
export const LEGACY_PATHS: Record<string, { url: string; folder: string; nested?: boolean }> = {
  login: { url: "/dang-nhap", folder: "/login" },
  partner: { url: "/dang-ky-hop-tac", folder: "/become-a-partner", nested: true },
  sports: { url: "/san-the-thao", folder: "/sports", nested: true },
  courts: { url: "/san", folder: "/courts", nested: true },
  areas: { url: "/khu-vuc", folder: "/areas", nested: true },
  map: { url: "/ban-do", folder: "/map" },
  explore: { url: "/kham-pha", folder: "/explore" },
  favorites: { url: "/yeu-thich", folder: "/favorites" },
  news: { url: "/tin-tuc", folder: "/blog", nested: true },
  pricing: { url: "/bang-gia", folder: "/pricing" },
  promotions: { url: "/khuyen-mai", folder: "/promotions" },
  howToBook: { url: "/huong-dan-dat-san", folder: "/how-to-book" },
  about: { url: "/ve-chung-toi", folder: "/about" },
  contact: { url: "/lien-he", folder: "/contact" },
  account: { url: "/tai-khoan", folder: "/account", nested: true },
  bookingInfo: { url: "/thong-tin-dat-phong", folder: "/booking-info", nested: true },
};
