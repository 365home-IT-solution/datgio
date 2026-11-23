---
paths:
  - "src/services/**"
  - "src/features/seo/**"
  - "src/app/**"
  - "wordpress/**"
---

# WordPress headless, cache và SEO

WordPress chỉ quản lý **bài viết + SEO** (Yoast hoặc Rank Math). Trang chủ, menu, sản phẩm… thuộc Next.js.

## Gọi WordPress

- Mọi request WordPress đi qua `src/services/wordpress/` (`wpFetch` trong `client.ts`).
  Trang và component **không** tự `fetch` WordPress.
- Request dùng `cache: "no-store"`: chỉ có **một** lớp cache là `"use cache"` + tag. Đừng để `fetch` tự cache.
- Lỗi mạng/5xx: thử lại 1 lần rồi **throw** (Next.js tiếp tục phục vụ bản cũ). Chỉ 4xx mới trả `null`.
  Không bao giờ cache "không tìm thấy" do lỗi tạm thời.
- Thêm trường REST mới: chỉ lấy đúng trường cần (`_fields`) như các hàm hiện có, để danh sách bài luôn gọn.
- Thêm kiểu dữ liệu vào `src/types/wordpress.ts`.

## Cache và revalidate

- Hàm đọc dữ liệu trong `services/wordpress/api.ts` dùng `"use cache"` + `cacheLife("cms")` + `cacheTag(...)`.
- Tag có sẵn (`wpTags` trong `api.ts`): `wp`, `wp:posts`, `wp:post:<slug>`, `wp:archives`, `wp:sitemap`,
  `wp:seo`, `wp:settings`, `wp:seo-pages`, `wp:redirects`. Dữ liệu mới thuộc nhóm nào thì gắn tag nhóm đó.
- Webhook WordPress → `POST /api/revalidate/` → `revalidateTag(tag, { expire: 0 })` (hết hạn **ngay**,
  không dùng stale-while-revalidate). Nút "Xoá cache" ở admin dùng `updateTag("wp")`.
- Thêm loại dữ liệu cần làm mới khi biên tập viên sửa → cập nhật **cả** mu-plugin
  (`wordpress/mu-plugins/nextjs-headless/`) lẫn tag ở phía Next.js.
- Trang dùng dữ liệu theo request (preview, tìm kiếm…) phải tuân theo quy tắc Cache Components của Next.js 16:
  đọc `node_modules/next/dist/docs/` trước khi dùng `cookies()`, `headers()`, `searchParams`, Suspense.

## SEO

- `services/wordpress/seo.ts` chuẩn hoá Yoast / Rank Math → `SeoData` → `Metadata` của Next
  (title, description, canonical, robots, OpenGraph, Twitter, JSON-LD). Trang mới dùng chung đường này;
  không tự viết `metadata` thủ công cho trang lấy SEO từ WordPress.
- URL trang WordPress được đổi sang domain Next bằng `rewriteWpUrls`; URL ảnh/file uploads đi qua proxy
  `/wp-content/uploads/` (và `/app/uploads/` cho Bedrock). Không để lộ domain CMS ra HTML công khai.
- Sitemap, robots, RSS đọc thiết lập SEO từ WordPress. Trang `noindex` bị loại khỏi sitemap.
- Trang Kiểm tra SEO (`/admin/seo`) dùng quy tắc ở `src/features/seo/seo-audit.ts`.
  Thêm quy tắc mới thì thêm vào đó và cập nhật `docs/huong-dan-bien-tap-seo.md` nếu biên tập viên cần biết.

## Redirect

- Redirect quản lý trong WordPress được nạp hai nơi: lúc build (`services/wordpress/build-redirects.ts`,
  dùng trong `next.config.ts`) và lúc chạy (`services/wordpress/redirects.ts` → `resolveRedirect()`).
- `build-redirects.ts` chạy trước khi Next khởi động nên **không import module `server-only` hay alias `@/`**.
  Giữ nguyên ràng buộc này.

## Chạy thử với WordPress local

Xem `docs/wordpress-local.md` (WordPress + SQLite trên máy). Khi dev local cần `NEXT_IMAGE_ALLOW_LOCAL_IP=true`;
**không bao giờ** bật ở production.
