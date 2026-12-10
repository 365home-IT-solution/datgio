import type { NextConfig } from "next";
import { LEGACY_PATHS } from "./src/constants/legacy-paths";
import { wordpressRedirects } from "./src/services/wordpress/build-redirects";
type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

/**
 * Cho phép next/image tối ưu ảnh từ WordPress.
 * - Host của WORDPRESS_URL (mọi đường dẫn: /wp-content/uploads, /app/uploads của Bedrock...)
 * - WORDPRESS_IMAGE_HOSTS: các host CDN offload ảnh, cách nhau dấu phẩy (vd cdn.365home.vn)
 */
function wordpressImagePatterns(): RemotePattern[] {
  const urls = [
    process.env.WORDPRESS_URL,
    ...(process.env.WORDPRESS_IMAGE_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean)
      .map((host) => (host.includes("://") ? host : `https://${host}`)),
  ];

  return urls.flatMap((raw): RemotePattern[] => {
    if (!raw) return [];
    try {
      const url = new URL(raw);
      return [
        {
          protocol: url.protocol.replace(":", "") as "http" | "https",
          hostname: url.hostname,
          port: url.port,
          pathname: "/**",
        },
      ];
    } catch {
      return [];
    }
  });
}

const nextConfig: NextConfig = {
  // Build gọn để triển khai: .next/standalone có sẵn server.js và đúng các gói cần chạy (không cần cài lại
  // node_modules, không cần mã nguồn src/ trên server)
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Khớp permalink WordPress (luôn có "/" cuối) để canonical không trỏ vào URL redirect
  trailingSlash: true,
  cacheLife: {
    // Nội dung WordPress: webhook /api/revalidate làm mới ngay khi đăng bài,
    // profile này chỉ là lưới an toàn nếu webhook không chạy.
    cms: {
      stale: 300, // 5 phút
      revalidate: 3600, // 1 giờ
      expire: 86400, // 1 ngày
    },
  },
  // URL tiếng Việt có sẵn → thư mục route tiếng Anh (xem src/constants/legacy-paths.ts)
  async rewrites() {
    return Object.values(LEGACY_PATHS).flatMap(({ url, folder, nested }) => [
      { source: url, destination: `${folder}/` },
      ...(nested ? [{ source: `${url}/:path+`, destination: `${folder}/:path+/` }] : []),
    ]);
  },
  async redirects() {
    return [
      // Trang 1 của tin tức trùng /tin-tuc/ → 308 ngay ở tầng routing (tránh nội dung trùng lặp)
      { source: "/tin-tuc/page/1", destination: "/tin-tuc/", permanent: true },
      // Trang đăng ký đối tác cũ gộp vào trang "Làm đối tác"
      { source: "/partner-signup", destination: "/dang-ky-hop-tac/", permanent: true },
      // Đường dẫn cũ của 365sport còn nằm trong thông báo, email, tin nhắn đã gửi
      {
        source: "/thong-tin-dat-phong/:code",
        destination: "/account/bookings/:code/",
        permanent: true,
      },
      {
        source: "/thong-tin-dat-phong/:code/:rest*",
        destination: "/account/bookings/:code/",
        permanent: true,
      },
      { source: "/bai-viet/:slug", destination: "/tin-tuc/:slug/", permanent: true },
      { source: "/quy-nhom/tao-moi", destination: "/funds/", permanent: true },
      { source: "/quy-nhom/:code", destination: "/funds/:code/", permanent: true },
      { source: "/lam-doi-tac", destination: "/dang-ky-hop-tac/", permanent: true },
      { source: "/dang-ky", destination: "/dang-nhap/", permanent: true },
      // Trang đặt phòng / tra cứu chỗ ở còn sót từ 365home: tra cứu đơn sân nằm ở trang Tài khoản
      { source: "/booking/:id", destination: "/account/", permanent: true },
      { source: "/booking/:id/payment", destination: "/account/", permanent: true },
      { source: "/ticket-booking", destination: "/account/", permanent: true },
      // Khu quản lý đối tác không có trang gốc → mở "Hôm nay". Đặt ở tầng routing vì layout khu này chỉ
      // render trang con sau khi nạp dữ liệu trình duyệt, redirect() trong page.tsx sẽ không chạy.
      { source: "/partner", destination: "/partner/today/", permanent: false },
      // Thư mục route tiếng Anh → URL tiếng Việt có sẵn của 365home.vn (một URL duy nhất cho SEO)
      ...Object.values(LEGACY_PATHS).flatMap(({ url, folder, nested }) => [
        { source: folder, destination: `${url}/`, permanent: true },
        ...(nested
          ? [{ source: `${folder}/:path+`, destination: `${url}/:path+/`, permanent: true }]
          : []),
      ]),
      // Redirect quản lý trong WordPress (Yoast Premium, Rank Math, Redirection, slug cũ).
      // Nạp lúc build; redirect thêm sau deploy được xử lý lúc chạy (redirectIfMoved).
      ...(await wordpressRedirects()),
    ];
  },
  images: {
    // Chỉ bật khi WordPress chạy trên máy (localhost) lúc phát triển — KHÔNG bật ở production
    dangerouslyAllowLocalIP: process.env.NEXT_IMAGE_ALLOW_LOCAL_IP === "true",
    remotePatterns: [
      ...wordpressImagePatterns(),
      // Poster video (JW Player, Mux dùng cho Video.js demo)
      { protocol: "https", hostname: "cdn.jwplayer.com" },
      { protocol: "https", hostname: "image.mux.com" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
