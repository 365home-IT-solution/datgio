# 365home

Next.js 16 (App Router, Cache Components) làm website, **WordPress headless** chỉ quản lý
**bài viết + SEO** (Yoast SEO hoặc Rank Math). Mọi nghiệp vụ, menu, trang chủ, trang sản phẩm…
thuộc Next.js. Gồm 2 khu vực: **client** (website công khai) và **admin** (quản trị).

Dữ liệu nghiệp vụ (tài khoản, đặt phòng…) do **backend NestJS** trong [`backend/`](backend/README.md) quản lý,
nối PostgreSQL theo cấu trúc 365home v3. Next.js gọi backend từ server, không đọc database trực tiếp.

📘 Tài liệu thêm:
[Hướng dẫn biên tập viên đăng bài chuẩn SEO](docs/huong-dan-bien-tap-seo.md) ·
[Chạy WordPress trên máy để phát triển](docs/wordpress-local.md) ·
[Vận hành: deploy, sao lưu, khôi phục, quay lại bản cũ](docs/van-hanh.md)

| Hạng mục      | Công nghệ                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------- |
| Framework     | Next.js 16.4 (Turbopack, `cacheComponents`, `partialPrefetching`), React 19.3                |
| Style         | Tailwind CSS v4 (`@theme` tokens, dark mode), `@tailwindcss/typography`                      |
| UI primitives | shadcn/ui (Radix UI) trong `src/components/ui`                                               |
| Animation     | Motion (Framer Motion) với `LazyMotion` + `m.*`                                              |
| Video         | Video.js v10 (`@videojs/react`), JW Player (cloud-hosted library)                            |
| Performance   | Priority Hints (`fetchPriority`), facade video, preload/preconnect, PPR + ISR                |
| CMS / SEO     | WordPress REST API + Yoast (`yoast_head_json`) / Rank Math (`getHead`)                       |
| Backend       | NestJS 12 + Prisma 7 + PostgreSQL 16 trong `backend/`, đăng nhập JWT (xem backend/README.md) |

---

## Bắt đầu

Yêu cầu Node.js ≥ 20.9.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Điền `.env.local` (xem [Biến môi trường](#biến-môi-trường)), rồi:

```bash
npm run dev
```

- Website: <http://localhost:3000>
- Admin: <http://localhost:3000/admin/> (tài khoản `users` có role admin trong backend, tạo thử bằng
  `npm run seed:staff` trong `backend/`)

Backend (đăng nhập, dữ liệu nghiệp vụ) chạy riêng, xem [backend/README.md](backend/README.md). Mọi đăng nhập
(khách, đối tác, admin) đều cần backend chạy (`BACKEND_URL`).

Chưa có WordPress? Để trống `WORDPRESS_URL` — site vẫn chạy với dữ liệu rỗng. Muốn thử với dữ liệu
thật, có thể trỏ tạm `WORDPRESS_URL` tới một site WordPress công khai có Yoast.

### Scripts

| Lệnh                   | Việc làm                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`          | Dev server (Turbopack), tự bật WordPress local nếu có (xem docs/wordpress-local.md) |
| `npm run dev:next`     | Chỉ chạy Next.js (không bật WordPress)                                              |
| `npm run build`        | Build production (prerender từ WordPress)                                           |
| `npm run start`        | Chạy bản build                                                                      |
| `npm run lint`         | ESLint                                                                              |
| `npm run typecheck`    | Sinh route types + `tsc --noEmit`                                                   |
| `npm run format`       | Prettier (kèm sắp xếp class Tailwind)                                               |
| `npm run format:check` | Kiểm tra format (dùng trong CI)                                                     |

---

## Kiến trúc

```
src/
├── app/
│   ├── layout.tsx              # <html lang="vi">, font Inter (vietnamese), Providers, metadataBase
│   ├── (client)/               # Website công khai — header/footer, JSON-LD Organization/WebSite
│   │   ├── page.tsx            # Trang chủ: SEO từ "SEO trang" "/" trong WordPress
│   │   ├── blog/               # Tin tức: URL /tin-tuc/, /tin-tuc/page/[n]/, /tin-tuc/[slug]/ (thư mục giữ tên blog, xem legacy-paths.ts)
│   │   ├── sports/ (+ [slug]/) # /san-the-thao/, /san-the-thao/[môn]/
│   │   ├── areas/ (+ [slug]/)  # /khu-vuc/, /khu-vuc/[tỉnh hoặc phường]/ (SEO local)
│   │   ├── courts/[slug]/      # Chi tiết sân /san/[tên-sân]/: ảnh, bảng giá, tiện ích, dịch vụ
│   │   ├── pricing/, promotions/, how-to-book/, about/, contact/  # /bang-gia/, /khuyen-mai/, /huong-dan-dat-san/, /ve-chung-toi/, /lien-he/
│   │   ├── account/            # /tai-khoan/: thông tin và lịch sử đặt sân (không index)
│   │   │   └── {category,tag,author}/[slug]/(page/[n]/)  # Trang lưu trữ
│   │   ├── preview/[type]/[id] # Xem trước bản nháp (Draft Mode)
│   │   ├── s/[[...location]]/  # Tìm chỗ ở: /s/, /s/<khu-vực>/ (bộ lọc trên URL, không index)
│   │   ├── [roomType]/[location]/[property]/[room]/  # Chi tiết phòng (giữ dạng URL của 365home.vn)
│   │   ├── booking/[id]/(payment/)  # Chi tiết đơn, thanh toán (không index)
│   │   ├── ticket-booking/     # Danh sách chuyến đi của tài khoản (URL cũ của 365home.vn)
│   │   ├── login/              # Đăng nhập / đăng ký khách (URL /dang-nhap/, xem constants/legacy-paths.ts)
│   │   └── [...missing]/       # URL không khớp → hỏi WordPress có redirect không → 404
│   ├── admin/
│   │   ├── login/              # Đăng nhập (login-form.tsx đặt cạnh page.tsx)
│   │   └── (dashboard)/        # Tổng quan, court-bookings/ (đặt sân: danh sách, tạo đơn tại quầy, chi tiết, nhận sân, huỷ và yêu cầu huỷ, lịch sân theo ngày, qua API backend), court-refunds/ (hoàn tiền khi huỷ đơn). Menu trái gom theo nhóm thu gọn nhiều tầng (`features/admin/components/nav.ts`), site-tree/ (cây trang website), areas/ (khu vực), promotions/ (khuyến mãi, chỉ đọc), rooms/, branches/, catalog/ (quản lý phòng qua API backend), media/ (thư viện ảnh: tải lên, sửa alt/title/caption, xoá, qua API backend); seo/, ui-kit/ ẩn khỏi menu — cần đăng nhập
│   ├── (partner)/              # Khu đối tác — layout riêng, không có header/thanh tìm kiếm của site
│   │   ├── become-a-partner/   # Đăng chỗ ở từng bước (URL /dang-ky-hop-tac/, xem constants/legacy-paths.ts)
│   │   └── partner/            # Khu quản lý, không index: today/, calendar/, listings/(/[id]), messages/, account/
│   ├── api/
│   │   ├── auth/[...nextauth]/ # NextAuth: đăng nhập qua backend, phiên, đăng xuất
│   │   ├── revalidate/         # Webhook WordPress → revalidateTag
│   │   └── draft/              # Bật / tắt Draft Mode
│   ├── wp-content/uploads/[...path]/   # Ảnh/file WordPress phục vụ qua domain chính (proxy)
│   ├── app/uploads/[...path]/          # Như trên, cho WordPress dạng Bedrock (/app/uploads)
│   ├── sitemap.ts, robots.ts, feed.xml/   # theo thiết lập SEO của WordPress
│   └── not-found.tsx
├── hooks/                      # use-in-view, use-mobile
└── proxy.ts                    # Chặn sớm /admin khi chưa đăng nhập
wordpress/
├── mu-plugins/nextjs-headless.php + nextjs-headless/   # Cài vào WordPress
└── local/                      # Script dựng WordPress + SQLite trên máy (docs/wordpress-local.md)
```

**Quy ước đặt file**

- Component chỉ dùng cho **một route** → đặt cạnh `page.tsx` của route đó (vd `login-form.tsx`, `purge-cache-button.tsx`).
- Import dùng alias `@/` (xem `tsconfig.json`).

### Luồng dữ liệu & cache

1. Getter trong `src/services/wordpress/api.ts` dùng `"use cache"` + `cacheLife("cms")` + `cacheTag(...)`.
   Kết quả nằm trong static shell → trang tải tức thì.
2. Biên tập viên đăng / sửa / hẹn giờ / đổi slug / xoá bài, đổi SEO trang hoặc thiết lập SEO →
   mu-plugin gửi `POST /api/revalidate/` → `revalidateTag(tag, { expire: 0 })` (hết hạn **ngay**;
   không dùng stale-while-revalidate vì lần render lại đầu tiên sẽ đọc dữ liệu cũ và có thể cache
   metadata 404 cho bài vừa đăng).
3. Profile `cms` (stale 5', revalidate 1h, expire 1 ngày) chỉ là lưới an toàn nếu webhook hỏng.
4. Lỗi mạng/5xx từ WordPress: thử lại 1 lần rồi throw — **không cache "không tìm thấy" nhầm**, Next.js
   tiếp tục phục vụ bản cũ. Chỉ 4xx mới trả `null`.
5. Admin → **Xoá cache WordPress** dùng `updateTag("wp")` (hết hạn ngay).
6. Request tới WordPress dùng `cache: "no-store"`: chỉ có **một** lớp cache (`"use cache"` + tag).
   Nếu để `fetch` tự cache, response nằm trong `.next/cache/fetch-cache` và bị tái dùng qua các lần
   build/deploy.

Cache tags: `wp` (tất cả), `wp:posts`, `wp:post:<slug>`, `wp:archives`, `wp:sitemap`, `wp:seo`,
`wp:settings`, `wp:seo-pages`, `wp:redirects`.

### SEO

- `src/services/wordpress/seo.ts` chuẩn hoá Yoast / Rank Math → `SeoData` → `Metadata` của Next:
  title, description, canonical, robots + googleBot (`max-snippet`, `max-image-preview`...), OpenGraph,
  Twitter, và JSON-LD (schema graph của plugin, có giải mã HTML entity).
- Mọi URL trang WordPress được đổi sang domain Next (`rewriteWpUrls`); URL tài nguyên (ảnh, file,
  `/wp-content`, `/app/uploads` của Bedrock, `/wp-json`) giữ nguyên.
- Nếu permalink WordPress khác route Next (vd WP `/slug/`, Next `/blog/slug/`), canonical / og:url /
  schema `@id` tự đổi sang route Next. Canonical tuỳ chỉnh trỏ nơi khác được giữ nguyên.
- `trailingSlash: true` để khớp permalink WordPress (canonical không trỏ vào URL redirect).
- Bài viết không có plugin SEO vẫn có metadata + JSON-LD `BlogPosting` dự phòng.

| Tính năng                                                                                                                           | Nguồn trong WordPress                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Title, description, robots, canonical, OG, Twitter, JSON-LD của **bài**                                                             | Hộp SEO của bài (`yoast_head_json` / Rank Math `getHead`)              |
| Rank Math chấm điểm **nội dung thật** của trang Next.js khi sửa "SEO trang"; SEO Analyzer phân tích domain Next.js                  | mu-plugin `rankmath-analysis.php`                                      |
| SEO **trang nghiệp vụ** Next.js (`pageMetadata(path)`, `<PageSchema>`)                                                              | Menu **SEO trang** (post type `seo_page`, ô "Đường dẫn Next.js")       |
| Chuyên mục chính, focus keyword, breadcrumb title, noindex hiệu lực                                                                 | REST field `nextjs_seo` (mu-plugin)                                    |
| Mã xác minh Google/Bing/Yandex/Baidu/Pinterest, Organization + `sameAs`                                                             | `/wp-json/nextjs/v1/seo`                                               |
| "Ngăn công cụ tìm kiếm" → noindex toàn site, robots `Disallow: /`, sitemap rỗng                                                     | Cài đặt → Đọc                                                          |
| Số bài/trang, múi giờ hiển thị ngày                                                                                                 | Cài đặt → Đọc / Tổng quan                                              |
| Trang chuyên mục / thẻ / tác giả (index hay noindex, tắt lưu trữ tác giả)                                                           | Thiết lập archive của plugin SEO                                       |
| Ảnh / file uploads phục vụ qua domain chính (`/wp-content/uploads/*` proxy, URL trong bài, og:image, schema, sitemap, RSS đổi theo) | Route Handler + `rewriteWpUrls` (tắt: `WORDPRESS_PROXY_UPLOADS=false`) |
| Sitemap (bài + ảnh, trang nghiệp vụ, lưu trữ — trừ noindex), RSS `/feed.xml`                                                        | Tự sinh                                                                |
| Redirect 301/308 lúc build + lúc chạy (slug cũ, đổi permalink, Yoast Premium / Rank Math / Redirection)                             | `/nextjs/v1/redirects`, `/nextjs/v1/resolve`                           |
| Giao diện, feed, sitemap trên domain WordPress → 301 sang Next                                                                      | mu-plugin `frontend.php`                                               |

Trên trang bài: breadcrumb + `BreadcrumbList`, mục lục (id h2/h3 bỏ dấu), thời gian đọc, ngày cập
nhật, thẻ `rel=tag`, tác giả `rel=author`, bài liên quan cùng chuyên mục chính.
Admin → **Kiểm tra SEO** (`/admin/seo/`, đã ẩn khỏi menu admin, vào bằng đường dẫn) chấm điểm từng bài và
kiểm tra thiết lập WordPress.

Admin & preview: `noindex` (metadata + header `X-Robots-Tag`).

> **Lưu ý 404:** route động dùng ISR + Partial Prerendering. Lần truy cập **đầu tiên** tới một URL không
> tồn tại trả HTTP 200 kèm `<meta name="robots" content="noindex">` (App Shell đã được stream);
> các lần sau trả **404** thật từ cache. Đây là hành vi chuẩn của Next 16 với Cache Components.

### Performance

- **Priority Hints**: ảnh đại diện bài viết (LCP) `fetchPriority="high"` + `loading="eager"` (Next tự
  thêm `<link rel="preload">`); card đầu tiên của danh sách blog ưu tiên cao, còn lại lazy.
  (Next 16 đã deprecate `priority` trên `next/image`.)
- **Video facade**: chỉ render poster + nút play; JS player tải khi gần viewport (`loadOn="visible"`)
  hoặc khi bấm (`loadOn="interaction"`). LCP không phụ thuộc JS player.
- Script bên thứ ba (JW Player) tải với `fetchpriority="low"`; `preconnect` tới CDN bằng API `react-dom`.
- Motion dùng `LazyMotion` + `m.*` (bundle nhỏ), tôn trọng `prefers-reduced-motion`.
- Partial Prefetching + static shell: trang client tải tức thì; admin stream phần cần session.

### Đăng nhập & bảo mật

- Đăng nhập qua backend NestJS bằng **NextAuth v4** (`src/features/auth/auth-options.ts`, provider Credentials
  `backend`): khách (OTP Zalo, đăng ký, mật khẩu), đối tác và admin (bảng `users`, email / số điện thoại +
  mật khẩu). Mỗi trang đăng nhập chỉ nhận đúng loại tài khoản của nó (`kind`: `customer` / `partner` / `admin`).
- Phiên là JWT của NextAuth trong cookie `httpOnly` mã hoá bằng `NEXTAUTH_SECRET`, giữ access token (15 phút)
  và refresh token (30 ngày) của backend; gần hết hạn thì tự làm mới, refresh token bị từ chối thì đăng xuất.
  Trình duyệt chỉ thấy `session.account` (thông tin tài khoản), **không** thấy token.
- Client đọc phiên bằng `useCustomer()` / `usePartnerAccount()` (`src/features/auth/use-account.ts`), server
  bằng `getAccount()` / `requireAdmin()` (`src/features/auth/session.ts`). Gọi API backend từ server qua
  `src/services/backend/`, kèm `X-Forwarded-For` để backend giới hạn số lần thử theo IP người dùng.
- `proxy.ts` chặn sớm `/admin` (chỉ giải mã cookie); `requireAdmin()` kiểm tra lại trong **mọi** trang và
  Server Action. Redirect sau đăng nhập chỉ cho phép đường dẫn `/admin/...`.

---

## Triển khai lên VPS (gói build sẵn)

VPS ít RAM nên **không build trên VPS** (`prisma generate`, `next build` bị tắt `Killed`). GitHub Actions
(workflow `Deploy`, `.github/workflows/deploy.yml`) dựng sẵn Next.js (`output: "standalone"`) và backend
mỗi lần chạy workflow (chạy tay, xem mục "Triển khai bằng workflow `Deploy`"), đóng thành một file `365home-bundle.tgz` (có file `VERSION` là mã commit) rồi gửi
lên VPS. VPS chỉ giải nén và khởi động lại PM2 bằng `scripts/deploy-bundle.sh`.

`NEXT_PUBLIC_*` được thay vào mã lúc build, nên gói chỉ dùng được cho đúng domain đã build. Domain mỗi môi trường đặt ở
variable `SITE_URL` của environment tương ứng (xem mục "Triển khai bằng workflow `Deploy`" bên dưới).

### Chuẩn bị VPS (một lần)

```bash
# Node 24 riêng cho tài khoản deploy (không đụng Node hệ thống của các trang khác)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.nvm/nvm.sh && nvm install 24

mkdir -p ~/apps/365home-test/shared ~/www/storage/private ~/www/storage/temp
chmod 750 ~/www/storage ~/www/storage/private ~/www/storage/temp
```

Mã nguồn chỉ cần để lấy `scripts/deploy-bundle.sh` và `deploy/ecosystem.config.cjs` (clone ở bất cứ đâu, vd
`~/www/test.365home.vn`). Cấu hình nằm ở `~/apps/365home-test/shared/` (không nằm trong gói, `chmod 600`):

- `backend.env`: biến của backend, xem `backend/.env.example` (production: `NODE_ENV=production`,
  `OTP_MODE=zns`, hai khoá JWT khác nhau, `DATABASE_URL`, `DATABASE_SCHEMA`, `REDIS_URL`, `MEDIA_*`).
- `web.env`: biến của Next.js. Server production **không khởi động** nếu thiếu `NEXT_PUBLIC_SITE_URL`,
  `WORDPRESS_URL`, `WORDPRESS_REVALIDATE_SECRET`, `WORDPRESS_PREVIEW_SECRET`, `BACKEND_URL`, `NEXTAUTH_URL`,
  `NEXTAUTH_SECRET` (xem bảng "Biến môi trường"); `BACKEND_URL=http://127.0.0.1:4000`.

### WordPress trên VPS (một lần)

`bash scripts/setup-wordpress.sh` cài WordPress cùng domain website: chạy trong Docker (`datgio-wp`, cổng nội bộ
9200, SQLite), chép mu-plugin của dự án, bật Rank Math, và cho Nginx chuyển riêng `/wp-*` sang WordPress. Dữ liệu ở
`~/apps/datgio-wordpress/` (nhớ sao lưu). Gỡ: xoá dòng `include snippets/datgio-wordpress.conf;` trong cấu hình Nginx,
tải lại Nginx rồi `docker rm -f datgio-wp`.

### Triển khai và quay lui

```bash
# Tải gói về VPS (cách 1: GitHub CLI đã đăng nhập; cách 2: tải ở tab Actions rồi scp)
gh run download --repo TruongDann/365home --name "365home-bundle-<mã-commit>" --dir /tmp/bundle

source ~/.nvm/nvm.sh && nvm use 24
NODE_BIN="$(nvm which 24)" scripts/deploy-bundle.sh /tmp/bundle/365home-bundle.tgz
pm2 status
```

Script giải nén vào `~/apps/365home-test/releases/<mã-commit>/`, cài gói production của backend
(`npm ci --omit=dev --ignore-scripts`, Prisma Client đã nằm sẵn trong `dist`), chuyển liên kết `current`, khởi động
lại ba tiến trình PM2 (`365home-test-api`, `365home-test-worker`, `365home-test-web`) và giữ 3 bản gần nhất. Quay lui:

```bash
ln -sfn ~/apps/365home-test/releases/<mã-commit-cũ> ~/apps/365home-test/current
pm2 restart 365home-test-api 365home-test-worker 365home-test-web
```

### Triển khai bằng workflow `Deploy` (chạy tay)

Workflow `Deploy` (`.github/workflows/deploy.yml`) **chỉ chạy khi bạn chạy tay**, không tự chạy khi merge vào `dev` hoặc `main`
(repo riêng tư nên mỗi phút GitHub Actions đều tính vào hạn mức; CI cũng chỉ chạy tay). Chạy bằng tab Actions →
Deploy → Run workflow (chọn nhánh `dev`) hoặc `gh workflow run Deploy --ref dev`, rồi theo dõi bằng `gh run watch`. Gom nhiều PR
đã merge vào một lần deploy để tiết kiệm phút. Mỗi lần chạy: build trên GitHub, gửi gói lên VPS qua SSH và chạy `scripts/deploy-bundle.sh`. Cả hai nhánh dùng environment `production` (một bộ biến, một thư mục, một cổng); khi cần tách môi trường test và
production thì tạo environment riêng và đổi `environment:` trong workflow.
Secrets đặt ở repo (Settings → Secrets and variables → Actions → Secrets), Variables đặt trong environment `production`
(Settings → Environments):

| Loại     | Tên              | Nơi đặt    | Giá trị                                                                       |
| -------- | ---------------- | ---------- | ----------------------------------------------------------------------------- |
| Secret   | `VPS_HOST`       | repo       | IP hoặc domain của VPS                                                        |
| Secret   | `VPS_USER`       | repo       | Tài khoản deploy trên VPS                                                     |
| Secret   | `VPS_SSH_KEY`    | repo       | Private key SSH (cả khối `-----BEGIN ... END-----`)                           |
| Secret   | `VPS_PORT`       | repo       | Cổng SSH (bỏ trống = 22)                                                      |
| Variable | `SITE_URL`       | mỗi env    | Domain có `https://`, vd `https://local.datgio.vn` (thay vào `NEXT_PUBLIC_*`) |
| Variable | `VPS_APP_DIR`    | mỗi env    | Thư mục triển khai, vd `~/apps/datgio-test`                                   |
| Variable | `APP_NAME`       | mỗi env    | Tiền tố tên tiến trình PM2, vd `datgio-test`                                  |
| Variable | `WEB_PORT`       | mỗi env    | Cổng Next.js, vd `3003` (không trùng site khác)                               |
| Variable | `RUN_MIGRATIONS` | môi trường | `true` để chạy migration database mỗi lần deploy (bỏ trống = tắt)             |

Môi trường cần `shared/web.env` và `shared/backend.env` riêng trong thư mục của nó, cổng backend (`PORT` trong
`backend.env`) không trùng các site khác trên VPS và `BACKEND_URL` trong `web.env` trỏ đúng cổng đó. Upstream Nginx trỏ về
`WEB_PORT`.

**Migration database.** Khi `RUN_MIGRATIONS=true`, `deploy-bundle.sh` chạy `backend/scripts/db-migrate.mjs` trước khi chuyển
sang bản mới; migration lỗi thì deploy dừng và bản đang chạy giữ nguyên. Prisma CLI không có trong gói production nên script
deploy cài đúng phiên bản vào `shared/prisma-cli` (một lần, dùng lại). `db-migrate.mjs` tự kiểm tra database rồi chạy, không
cần sửa database bằng tay:

- Schema lấy từ `DATABASE_SCHEMA` trong `backend.env` (mặc định `public`), cùng biến ứng dụng dùng; **không** phụ thuộc
  `?schema=` trong `DATABASE_URL`. Schema chưa có thì được tạo (user cần quyền `CREATE` trên database).
- Schema trống, hoặc đã có lịch sử migration: chạy `prisma migrate deploy` (migration đã áp dụng được bỏ qua).
- Schema đã có đủ bảng của `0_init` nhưng chưa có lịch sử (vd nhập từ bản dump v3): tự đánh dấu `0_init` đã chạy (baseline)
  rồi `migrate deploy`.
- Schema có bảng nhưng thiếu bảng của `0_init`: dừng và báo rõ, không sửa gì.
- Script không xoá hay di chuyển dữ liệu. Nếu `public` còn bảng của migration cũ (tạo trước khi đặt `DATABASE_SCHEMA`), script
  chỉ cảnh báo; muốn dọn thì tự chạy `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.

Chạy lại workflow `Deploy` (Actions → Run workflow) là an toàn. Migration báo `failed` thì sửa nguyên nhân, trên VPS chạy
`migrate resolve --rolled-back <tên-migration>` trong `~/apps/<thư-mục-deploy>/current/backend` (bằng
`"$(nvm which 24)" node_modules/prisma/build/index.js`, kèm `DATABASE_URL` có `?schema=<schema>`) rồi chạy lại.

Tạo khoá riêng cho deploy: `ssh-keygen -t ed25519 -f deploy_key_datgio -N ""`, dán `deploy_key_datgio.pub` vào
`~/.ssh/authorized_keys` của tài khoản deploy trên VPS, dán `deploy_key_datgio` (private) vào secret `VPS_SSH_KEY`.
VPS vẫn cần chuẩn bị một lần (Node 24 bằng nvm, PM2) như mục trên.

## Cấu hình WordPress

1. **mu-plugin**: copy `wordpress/mu-plugins/nextjs-headless.php` **và** thư mục
   `wordpress/mu-plugins/nextjs-headless/` vào `wp-content/mu-plugins/`, rồi thêm vào `wp-config.php`:

   ```php
   define( 'NEXTJS_URL', 'https://365home.vn' );
   define( 'NEXTJS_REVALIDATE_SECRET', '...giống WORDPRESS_REVALIDATE_SECRET...' );
   define( 'NEXTJS_PREVIEW_SECRET', '...giống WORDPRESS_PREVIEW_SECRET...' );
   // define( 'NEXTJS_REDIRECT_FRONTEND', false ); // tắt 301 giao diện WP → Next (mặc định bật)
   define( 'NEXTJS_API_KEY', '...giống WORDPRESS_API_KEY...' );  // khoá REST API, chỉ Next.js đọc được
   // define( 'NEXTJS_ALLOW_XMLRPC', true );        // bật lại XML-RPC nếu cần (mặc định tắt)
   ```

2. **Đường dẫn tĩnh**: Tuỳ chỉnh `/blog/%postname%/`, tiền tố chuyên mục `blog/category`,
   tiền tố thẻ `blog/tag` (khớp route Next → canonical của plugin SEO đúng ngay).
3. **Plugin SEO** — dự án đang dùng **Rank Math** (`WORDPRESS_SEO_PROVIDER=rankmath`); Yoast vẫn
   được hỗ trợ (`yoast`). Với Rank Math:
   - Hoàn tất **Setup Wizard** (kết nối tài khoản Rank Math miễn phí hoặc bấm _Skip_). Chưa xong
     bước này thì Rank Math **không xuất SEO và không có REST** — website dùng metadata dự phòng.
   - General Settings → Others → bật **Headless CMS Support** (endpoint `rankmath/v1/getHead`).
   - Đang chuyển từ Yoast: **Status & Tools → Import & Export → Other Plugins → Yoast SEO**, chọn
     Settings, Post Meta, Term Meta, User Meta, Redirections → Import, rồi tắt Yoast.
   - mu-plugin tự bật `title-tag` cho theme (Rank Math chỉ xuất `<title>` khi theme hỗ trợ) và giúp
     `getHead` nhận ra "SEO trang".

   Thiết lập chi tiết: [hướng dẫn biên tập](docs/huong-dan-bien-tap-seo.md#thiết-lập-chung-quản-trị-viên).

4. **SEO trang**: tạo một mục cho mỗi trang trong `src/constants/site-pages.ts` (ít nhất `/` và `/tin-tuc/`; đường dẫn công khai của tin tức là `/tin-tuc/`, permalink WordPress vẫn là `/blog/%postname%/`).
5. **Xem trước bản nháp**: tạo Application Password cho một user biên tập, điền
   `WORDPRESS_APP_USER` / `WORDPRESS_APP_PASSWORD`.
6. Ảnh offload sang CDN (S3, R2, BunnyCDN...)? Thêm host vào `WORDPRESS_IMAGE_HOSTS`.
   Ảnh trong thư mục uploads của WordPress được website phục vụ lại qua domain chính; nên thêm
   header `X-Robots-Tag: noindex` cho `/wp-content/uploads/` **trên server CMS** (nginx:
   `location /wp-content/uploads/ { add_header X-Robots-Tag "noindex"; }`) để Google chỉ index bản
   trên domain chính.
7. Mở `/admin/seo/` để kiểm tra mọi thiết lập đã đạt.

**Giới hạn đã biết**

- Redirect khai báo trong plugin được nạp vào `next.config` **lúc build**; redirect thêm sau deploy
  vẫn hoạt động qua tra cứu lúc chạy (308 kèm meta refresh) cho tới lần deploy kế tiếp.
- Rank Math: SEO lấy qua `getHead` (WordPress giả lập request theo URL) nên mỗi bài/trang tốn một
  request tới WordPress khi cache hết hạn; trang Kiểm tra SEO gọi tuần tự cho 30 bài.
- WordPress staging/local (`WP_ENVIRONMENT_TYPE` ≠ production): Yoast không lưu indexable và trả SEO
  giống nhau cho mọi bài trong request danh sách — mu-plugin đã vá (xoá bộ nhớ đệm của Yoast mỗi bài).

## Biến môi trường

| Biến                               | Bắt buộc | Mô tả                                                            |
| ---------------------------------- | -------- | ---------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`             | ✓        | Domain frontend (canonical, sitemap, OG)                         |
| `WORDPRESS_URL`                    | ✓        | Gốc WordPress, không có `/` cuối                                 |
| `FEATURE_OPEN_MATCH`               |          | `true` để bật trang kèo (Tìm bạn chơi); cùng giá trị với backend |
| `WORDPRESS_SEO_PROVIDER`           |          | `yoast` (mặc định) \| `rankmath`                                 |
| `WORDPRESS_IMAGE_HOSTS`            |          | Host CDN ảnh, cách nhau dấu phẩy                                 |
| `NEXT_IMAGE_ALLOW_LOCAL_IP`        |          | `true` chỉ khi WordPress chạy trên máy lúc dev                   |
| `WORDPRESS_PROXY_UPLOADS`          |          | `false` để tắt phục vụ uploads qua domain chính (mặc định bật)   |
| `WORDPRESS_REVALIDATE_SECRET`      | ✓        | Secret webhook revalidate                                        |
| `WORDPRESS_PREVIEW_SECRET`         | ✓        | Secret Draft Mode                                                |
| `WORDPRESS_APP_USER` / `_PASSWORD` |          | Application Password để đọc bản nháp                             |
| `WORDPRESS_API_KEY`                | nên có   | Khoá gửi kèm mọi request tới REST API (header `X-Nextjs-Key`)    |
| `BACKEND_URL`                      | ✓        | Gốc API backend NestJS, mặc định `http://localhost:4000`         |
| `NEXTAUTH_URL`                     | ✓        | URL công khai của site (NextAuth tạo link callback, cookie)      |
| `NEXTAUTH_SECRET`                  | ✓        | ≥ 32 ký tự, mã hoá cookie phiên NextAuth                         |
| `NEXT_PUBLIC_JWPLAYER_LIBRARY_URL` |          | `https://cdn.jwplayer.com/libraries/<id>.js` (gắn license JW)    |

Sinh secret ngẫu nhiên:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Dùng component

```tsx
import { VideoJsPlayer } from "@/components/video/videojs-player";
import { JwPlayer } from "@/components/video/jw-player";

// Video đầu trang (là LCP) → priority
<VideoJsPlayer src="https://.../video.mp4" poster="https://.../poster.jpg" title="Giới thiệu" priority />

// JW Player theo media ID, chỉ tải khi bấm play
<JwPlayer mediaId="abcd1234" title="Tour nhà mẫu" loadOn="interaction" />
```

Video.js 10 phát hành dưới tên `@videojs/react` (gói `video.js` v10 không còn chứa player). Phát HLS/DASH
trên mọi trình duyệt: cài adapter tương ứng (vd `@videojs/hlsjs-video`) — xem
`node_modules/@videojs/react/docs/llms.txt`.

Tham khảo trực quan tất cả component tại `/admin/ui-kit/`.

---

## Quy trình Git

Mỗi bước công việc: **1 issue → 1 nhánh → commit theo Conventional Commits → 1 PR vào `dev` (squash merge)**.
Khi `dev` đã ổn, mở **PR phát hành `dev` → `main`** (merge commit).

```bash
git switch dev && git pull
git switch -c feat/<số-issue>-<mô-tả-ngắn>   # vd: feat/52-git-workflow
# ...code, commit...
git push -u origin HEAD
gh pr create --base dev                        # tiêu đề: feat(scope): mô tả, nội dung: Closes #<issue>
```

Phát hành (sau khi các PR việc đã vào `dev`):

```bash
gh pr create --base main --head dev --title "chore(release): <mô tả>" --body "<các thay đổi>"
gh pr merge <số-PR> --merge          # không dùng --delete-branch: giữ nhánh dev
```

| Thứ     | Quy ước                                                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Nhánh   | `<type>/<số-issue>-<mô-tả-ngắn>` (chữ thường, gạch ngang), tách từ `dev`                                                     |
| `type`  | `feat` `fix` `docs` `refactor` `perf` `test` `build` `ci` `chore` `security` `style`                                         |
| Commit  | `<type>(<scope>): <mô tả>` ≤ 100 ký tự, vd `feat(seo): add canonical`                                                        |
| PR việc | Vào `dev`; tiêu đề cùng dạng commit; mô tả có `Closes #<issue>`; dùng `.github/pull_request_template.md`                     |
| Merge   | PR việc → `dev`: **squash**, xoá nhánh việc bằng `--delete-branch`. PR phát hành `dev` → `main`: **merge commit**, giữ `dev` |
| `dev`   | Nhánh tích hợp: không commit/push trực tiếp, chỉ nhận PR việc                                                                |
| `main`  | Nhánh ổn định/production: không commit/push trực tiếp, chỉ nhận PR phát hành từ `dev`                                        |

Ràng buộc tự động:

- **Git hooks** (`.githooks/`, tự bật sau `npm install` nhờ script `prepare`; bật tay: `git config core.hooksPath .githooks`):
  `pre-commit` chặn commit lên `main`/`dev`, `commit-msg` kiểm tra Conventional Commits, `pre-push` chặn push lên `main`/`dev` và tên nhánh sai.
- **GitHub Actions không tự chạy** (repo riêng tư nên mỗi phút đều tính vào hạn mức): `ci.yml` (lint → typecheck → format:check → build)
  và `deploy.yml` chỉ chạy tay. Lint, typecheck, format:check, build chạy ở máy trước khi mở PR và ghi kết quả vào mô tả PR. Tên nhánh
  và Conventional Commits do Git hooks kiểm ở máy; tiêu đề PR, `Closes #<issue>` và "PR vào `main` chỉ từ `dev`" do người mở PR giữ
  (trước đây có `pr-policy.yml`, đã bỏ vì cần chạy ở mỗi PR).
- **CODEOWNERS** (`.github/CODEOWNERS`): tự yêu cầu review.

> Hooks có thể bị bỏ qua bằng `--no-verify`; vì vậy chỉ merge PR khi mô tả đã ghi đủ kết quả kiểm tra ở máy. Chặn cứng trên GitHub
> (branch protection / rulesets) cần repo public hoặc gói GitHub Pro/Team.

> Next.js 16 có thay đổi lớn so với các bản trước. Trước khi viết code, đọc tài liệu đi kèm tại
> `node_modules/next/dist/docs/` (xem `AGENTS.md`).
