/** Cấu hình công khai của site (an toàn để dùng cả ở client). */
export const siteConfig = {
  name: "datgio.vn",
  description:
    "Đặt sân thể thao online: pickleball, cầu lông, tennis, bóng đá. Xem giờ trống, chọn giờ và đặt sân trực tuyến.",
  locale: "vi_VN",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
} as const;

/**
 * `<link rel="alternate" type="application/rss+xml">`. Phải lặp lại ở metadata từng trang vì
 * Next.js ghi đè cả object `alternates` khi trang đặt canonical.
 */
export const rssAlternate = {
  "application/rss+xml": [{ url: "/feed.xml", title: `${siteConfig.name} — Blog` }],
};

export function absoluteUrl(path = "/") {
  return new URL(path, siteConfig.url).toString();
}
