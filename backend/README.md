# Backend 365home (NestJS)

API nghiệp vụ cho website Next.js (và app di động sau này), nối PostgreSQL theo cấu trúc 365home v3
(Prisma Migrate, mốc `prisma/migrations/0_init`). Next.js **không** đọc/ghi database trực tiếp: đăng nhập qua backend để
lấy JWT, rồi gọi API kèm `Authorization: Bearer <access token>`.

| Hạng mục  | Công nghệ                                                                    |
| --------- | ---------------------------------------------------------------------------- |
| Framework | NestJS 12 (ES module), Node.js ≥ 20.19 (khuyên dùng Node 24)                 |
| Database  | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), model sinh từ schema v3      |
| Đăng nhập | JWT (`@nestjs/jwt`, `passport-jwt`): access token + refresh token            |
| Mật khẩu  | argon2id (`@node-rs/argon2`); đọc được bcrypt cũ của Laravel (`bcrypt`)      |
| Kiểm tra  | zod (biến môi trường qua `@nestjs/config`, body request)                     |
| Vận hành  | Swagger (`/docs`), helmet, `@nestjs/throttler`, log pino, `@nestjs/terminus` |

## Chạy trên máy

Cần Docker (Postgres chạy trong container, cổng 5433).

```bash
cd backend
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run start:dev
```

- `npm install` tự sinh Prisma Client (`src/generated/prisma`, không commit).
- `db:up` tạo database `home365` trống; `db:migrate` tạo toàn bộ bảng (mốc `0_init` = schema v3) và các
  thay đổi sau đó. Làm lại từ đầu: `npm run db:down -- -v`, `npm run db:up`, `npm run db:migrate`.
- Database dev tạo **trước** khi có migration (Docker đã tự nạp schema v3): chạy `npm run db:baseline` một lần
  rồi `npm run db:migrate`.
- Đổi `JWT_SECRET` / `JWT_REFRESH_SECRET` trong `.env` thành chuỗi ngẫu nhiên (hai giá trị khác nhau).
- Tài liệu API: <http://localhost:4000/docs> (JSON: `/docs-json`).

Tạo tài khoản admin / đối tác để thử đăng nhập:

```bash
npm run seed:staff -- --email admin@365home.local --password "mat-khau-dai" --role super-admin
npm run seed:staff -- --email doitac@example.com --password "..." --partner <partner-uuid>
```

Dữ liệu mẫu cho luồng đặt sân (3 đối tác, 6 chi nhánh, mỗi chi nhánh 2 sân chơi và bảng giá, dịch vụ đi kèm, theo bộ mẫu của
365sport). Chạy lại không tạo trùng, chỉ thêm; **từ chối chạy vào database server** (cấu hình `.env.server-db`) nếu không có
`--allow-server`:

```bash
npm run seed:sport-demo
```

| Lệnh                | Việc làm                                                         |
| ------------------- | ---------------------------------------------------------------- |
| `npm run start:dev` | Chạy API (cổng 4000), tự build lại khi sửa                       |
| `npm run lint`      | ESLint                                                           |
| `npm run typecheck` | `tsc --noEmit`                                                   |
| `npm run build`     | Build vào `dist/` (`npm start` để chạy)                          |
| `npm run db:pull`   | Đọc lại cấu trúc database → `prisma/schema.prisma` + sinh client |

### Chuyển giữa database local và database server

Dùng một lệnh thay vì sửa `.env` bằng tay (chạy trong thư mục `backend`):

| Lệnh                                   | Việc làm                                                     |
| -------------------------------------- | ------------------------------------------------------------ |
| `npm run db:use -- local`              | Dùng database local                                          |
| `npm run db:use -- server`             | Dùng database server (**dữ liệu thật**)                      |
| `npm run db:use -- status`             | Đang dùng cấu hình nào (che mật khẩu)                        |
| `npm run db:use -- save local\|server` | Lưu cấu hình hiện tại của `.env` thành `local` hoặc `server` |

Mỗi cấu hình là một file `.env.local-db` hoặc `.env.server-db` (git bỏ qua) chỉ giữ 3 khoá: `DATABASE_URL`,
`DATABASE_SCHEMA`, `MEDIA_PUBLIC_URL`. Chuyển cấu hình chỉ thay 3 khoá này trong `.env`, các khoá khác giữ nguyên.
Chưa có `.env.local-db` thì lệnh `local` tạo mẫu để bạn điền mật khẩu và tên database. Sau khi chuyển, khởi động lại
backend. Với `server`: cần tunnel SSH đang mở (cổng tunnel đổi thì sửa `.env.server-db`) và không chạy
`db:migrate`, `db:baseline` hay script nhập tay trên đó (deploy tự chạy migration).

## Database và migration

Cấu trúc database do **Prisma Migrate** quản lý (`prisma/migrations/`). Mốc `0_init` là schema 365home v3
nguyên bản (SQL viết tay, giữ chú thích cột, ràng buộc `CHECK`); mỗi thay đổi sau đó là một thư mục
`<thời điểm>_<tên>/migration.sql`. Đã lên `main` thì không sửa migration cũ, chỉ thêm migration mới.

| Lệnh                     | Việc làm                                                                          |
| ------------------------ | --------------------------------------------------------------------------------- |
| `npm run db:migrate`     | Chạy các migration chưa chạy (`prisma migrate deploy`), dùng cả khi triển khai    |
| `npm run db:migrate:new` | Tạo thư mục migration mới (`prisma migrate dev --create-only`) để viết SQL        |
| `npm run db:baseline`    | Đánh dấu `0_init` đã chạy, **một lần** cho database đã có sẵn schema v3           |
| `npm run db:pull`        | Sau khi chạy migration: cập nhật `prisma/schema.prisma` và sinh lại Prisma Client |

Thêm thay đổi cấu trúc: viết `migration.sql` (SQL thuần, có `COMMENT ON COLUMN` tiếng Việt), `npm run
db:migrate`, `npm run db:pull`, commit cả migration lẫn `schema.prisma`.

**Database đang chạy (server, production):** lần đầu chuyển sang migration, chạy `npm run db:baseline` một
lần (database đã có schema v3 từ trước), sau đó mỗi lần triển khai chạy `npm run db:migrate`.

## Biến môi trường

| Biến                                                              | Bắt buộc | Ý nghĩa                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                    | ✔        | Chuỗi kết nối PostgreSQL                                                                                                                                                                                                                                                                                                       |
| `DATABASE_SCHEMA`                                                 |          | Schema chứa các bảng, mặc định `public` (database nhập từ bản dump v3: `365home`)                                                                                                                                                                                                                                              |
| `MEDIA_ROOT`                                                      |          | Gốc lưu tệp, mặc định `storage` (có `public/`, `private/`, `tmp/`)                                                                                                                                                                                                                                                             |
| `MEDIA_PUBLIC_DIR`                                                |          | Thư mục ảnh công khai nếu không theo `MEDIA_ROOT/public` (vd `~/www/media.365home.vn`)                                                                                                                                                                                                                                         |
| `MEDIA_PRIVATE_DIR`                                               |          | Thư mục giấy tờ riêng tư nếu không theo `MEDIA_ROOT/private`                                                                                                                                                                                                                                                                   |
| `MEDIA_TMP_DIR`                                                   |          | Thư mục file gốc chờ xử lý nếu không theo `MEDIA_ROOT/tmp`                                                                                                                                                                                                                                                                     |
| `JWT_SECRET`                                                      | ✔        | ≥ 32 ký tự; ký access token và mã đăng ký tạm                                                                                                                                                                                                                                                                                  |
| `JWT_REFRESH_SECRET`                                              | ✔        | ≥ 32 ký tự, khác `JWT_SECRET`; ký refresh token                                                                                                                                                                                                                                                                                |
| `JWT_ACCESS_TTL`                                                  |          | Hạn access token (giây), mặc định 900 (15 phút)                                                                                                                                                                                                                                                                                |
| `JWT_REFRESH_TTL`                                                 |          | Hạn refresh token (giây), mặc định 2592000 (30 ngày)                                                                                                                                                                                                                                                                           |
| `ADMIN_ROLES`                                                     |          | Tên role (bảng `roles`) được coi là admin, cách nhau dấu phẩy                                                                                                                                                                                                                                                                  |
| `OTP_MODE`                                                        |          | `zns` (mặc định, chưa nối Zalo → 503) hoặc `dev` (mã 6 số bất kỳ, cấm ở production)                                                                                                                                                                                                                                            |
| `TRUST_PROXY`                                                     |          | Proxy được tin để lấy IP thật từ `X-Forwarded-For` (server Next.js), mặc định `loopback`                                                                                                                                                                                                                                       |
| `PAYMENT_BANK_BIN`, `PAYMENT_BANK_ACCOUNT`, `PAYMENT_BANK_HOLDER` |          | Tài khoản nhận phí gói dịch vụ đối tác qua VietQR (BIN 6 số, số tài khoản, tên chủ tài khoản); đặt đủ cả ba hoặc bỏ trống (bỏ trống thì đối tác không tự gia hạn gói). Không dùng nhận tiền đặt sân: sân nhận vào tài khoản đối tác (bảng `partner_sepay_accounts`), đối tác chưa có tài khoản thì sân không nhận chuyển khoản |
| `PAYMENT_BANK_NAME`                                               |          | Tên ngân hàng hiện cho đối tác khi trả phí gói (vd Vietcombank), không bắt buộc                                                                                                                                                                                                                                                |
| `PAY2S_WEBHOOK_TOKEN`                                             |          | Token webhook Pay2S (my.pay2s.vn > Danh sách webhook > biểu tượng chìa khoá); đặt endpoint webhook là `/webhooks/pay2s`. Có token thì tiền chuyển khoản về tự ghi nhận vào đơn; bỏ trống thì endpoint tắt (503)                                                                                                                |
| `SEPAY_WEBHOOK_KEY`                                               |          | Khoá API webhook Sepay (kiểu chứng thực API Key); đặt endpoint webhook là `/webhooks/sepay`. Bỏ trống thì endpoint tắt (503)                                                                                                                                                                                                   |
| `PAYOS_CHECKSUM_KEY`                                              |          | Checksum key của kênh thanh toán PayOS; đặt endpoint webhook là `/webhooks/payos`. Bỏ trống thì endpoint tắt (503)                                                                                                                                                                                                             |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`                                |          | Khoá kênh PayOS chung để tạo link thanh toán; đối tác có thể nhập khoá riêng ở khu đối tác. Bỏ trống thì chỉ dùng khoá riêng                                                                                                                                                                                                   |
| `PAYOS_API_URL`                                                   |          | Mặc định `https://api-merchant.payos.vn`                                                                                                                                                                                                                                                                                       |
| `PAYOS_RETURN_URL`                                                |          | Trang khách quay lại sau khi thanh toán/huỷ trên PayOS (mặc định `http://localhost:3000/account/`)                                                                                                                                                                                                                             |
| `FEATURE_OPEN_MATCH`                                              |          | Bật "Tìm bạn chơi" (ghép kèo) như 365sport; mặc định tắt, tắt thì API trả 404                                                                                                                                                                                                                                                  |
| `SWAGGER_ENABLED`                                                 |          | Bật `/docs`; mặc định bật khi không phải production                                                                                                                                                                                                                                                                            |
| `PORT`                                                            |          | Mặc định 4000                                                                                                                                                                                                                                                                                                                  |

Production: thiếu biến, còn giá trị mẫu `change-me…`, hai khoá JWT trùng nhau hoặc `OTP_MODE=dev` thì
server **dừng ngay** khi khởi động.

## Đăng nhập (JWT)

Đăng nhập thành công trả `{ user, accessToken, accessTokenExpiresAt, refreshToken }`. Lỗi trả
`{ statusCode, code, message }`: `code` ổn định để client xử lý, `message` tiếng Việt hiện cho người dùng.
Chi tiết body từng route xem `/docs`.

| Route                             | Cần token | Việc làm                                                                 |
| --------------------------------- | --------- | ------------------------------------------------------------------------ |
| `POST /auth/customers/otp`        |           | Gửi OTP Zalo tới số điện thoại khách                                     |
| `POST /auth/customers/otp/verify` |           | Số đã có tài khoản → đăng nhập; số mới → `registrationToken` (15 phút)   |
| `POST /auth/customers/register`   |           | Hoàn tất đăng ký (họ tên, ngày sinh, mật khẩu không bắt buộc)            |
| `POST /auth/customers/login`      |           | Khách đăng nhập bằng số điện thoại + mật khẩu                            |
| `POST /auth/staff/login`          |           | Admin / đối tác / nhân viên (bảng `users`) bằng email hoặc số điện thoại |
| `POST /auth/refresh`              |           | Đổi refresh token lấy cặp token mới (đọc lại tài khoản, role)            |
| `GET /auth/me`                    | ✔         | Tài khoản đang đăng nhập                                                 |
| `GET /health`                     |           | Server + database                                                        |

- **Loại tài khoản** (`user.kind`, có trong access token): `customer` (bảng `customers`), `admin` (users có
  role trong `ADMIN_ROLES`), `partner` (users có `partner_id`), `staff` (users khác). Route mới mặc định cần
  token; route công khai gắn `@Public()`, giới hạn loại tài khoản bằng `@Kinds("admin")`.
- **Token:** access token 15 phút, refresh token 30 ngày (khoá riêng). Mỗi lần làm mới, backend đọc lại tài
  khoản: đã xoá / bị khoá thì không cấp nữa, đổi role có hiệu lực ngay.
- **Mật khẩu:** mật khẩu mới băm argon2id. Chuỗi băm bcrypt cũ của Laravel (`$2y$`) vẫn đăng nhập được
  (đổi tiền tố thành `$2b$` để kiểm tra); đăng nhập đúng thì băm lại bằng argon2id.
- **Giới hạn:** theo IP 120 request / phút, route đăng nhập 20 / phút; thêm theo số điện thoại / tài khoản
  (giữ trong bộ nhớ): gửi OTP 1 lần / 60 giây và 5 lần / giờ, nhập sai OTP hoặc mật khẩu 5 lần / 15 phút.
  Chạy nhiều bản backend thì chuyển bộ đếm sang Redis.
- Tài khoản bật 2FA (`two_factor_confirmed_at`) chưa đăng nhập được (403), website mới chưa hỗ trợ.

## Quản lý phòng (admin)

Chỉ tài khoản `kind = admin` (`@Kinds("admin")`, khách / đối tác nhận 403). Thêm bằng `POST` (đủ trường),
sửa bằng `PATCH` (chỉ gửi trường cần đổi). Chưa có xoá: ẩn bằng `isActive`. Đổi tên không đổi `slug`
(slug nằm trong URL công khai). Id phòng là ULID 26 ký tự (`rooms.id`, `char(26)`).

| Route                                         | Việc làm                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET/POST /admin/room-types`, `PATCH …/:id`   | Loại phòng (`room_types`), kèm số phòng đang dùng                               |
| `GET/POST /admin/amenities`, `PATCH …/:id`    | Tiện ích dùng chung (`room_amenities`, `partner_id` rỗng), nhóm theo `type`     |
| `GET/POST /admin/branches`, `GET/PATCH …/:id` | Chi nhánh (`branches`, chưa xoá), kèm số phòng và địa chỉ (xem bên dưới)        |
| `GET /admin/rooms?q=&branchId=&status=&page=` | Danh sách phòng, lọc theo tên / chi nhánh / `active` \| `hidden`                |
| `GET /admin/rooms/stats`                      | Số liệu cho trang Tổng quan (thiếu chi nhánh, thiếu giá, đang ẩn…)              |
| `GET/POST /admin/rooms`, `GET/PATCH …/:id`    | Phòng, ghi luôn tiện ích (`room_amenity_assigns`) và đặc điểm (`room_specials`) |

**Địa chỉ chi nhánh** theo đơn vị hành chính hiện hành (sau sáp nhập 2025: Tỉnh/Thành phố → Phường/Xã, không còn cấp huyện), chọn từ API
`https://provinces.open-api.vn/api/v2/` (Next.js gọi và cache 24 giờ, backend không gọi API ngoài). Lưu **cột trực tiếp trên `branches`**
(migration `branch_location`): `province_code` + `province_name`, `ward_code` + `ward_name`, `address` (số nhà, đường); mã để lọc và tìm,
tên chụp lại để hiển thị không phụ thuộc API. Không dùng các bảng cũ `provinces`, `wards`, `province_branches` (dữ liệu trước sáp nhập).
Ràng buộc (cả ở API lẫn `CHECK` của database): mã đi kèm tên; có phường thì phải có tỉnh (400 `location_invalid`). Khi sửa: không
gửi trường địa chỉ = giữ nguyên; đổi tỉnh mà không gửi phường = xoá phường cũ (thuộc tỉnh khác).

Chưa làm: khung giờ và giá theo ngày (`time_slots`, `room_time_slots`, `override_room_prices`, bảng giá),
ảnh phòng (`media_attachments`), khoá cửa (TTLock).

## Quản lý sân thể thao (admin)

Bộ bảng riêng cho sân thể thao (migration `sport_courts`), **không dùng lại `rooms`** của khách sạn: các bảng đặt giờ làm
sau nối khoá ngoại vào `courts`. Quy ước giống phần phòng: chỉ `kind = admin`, thêm bằng `POST` (đủ trường), sửa bằng
`PATCH` (chỉ gửi trường cần đổi), đổi tên không đổi `slug`. Id là số nguyên (`bigint`).

| Bảng                                                   | Nội dung                                                                                  |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `sport_categories`                                     | Danh mục môn thể thao / loại sân (bóng đá, cầu lông…)                                     |
| `courts`                                               | Sân thể thao: thông tin cơ bản, địa chỉ riêng (tỉnh, phường, số nhà, toạ độ), ảnh         |
| `court_units`                                          | Sân chơi (Sân 1 … Sân N) của một sân; `price_mode` = `shared` (bảng giá chung) hoặc `own` |
| `court_price_tables`, `…_columns`, `…_rows`, `…_cells` | Bảng giá: một bảng chung mỗi sân (`unit_id` trống) và tối đa một bảng riêng mỗi sân chơi  |
| `court_amenities`, `court_amenity_assigns`             | Tiện ích (đèn chiếu sáng, phòng thay đồ…) và sân nào có tiện ích nào                      |
| `court_services`, `court_service_assigns`              | Dịch vụ đi kèm (thuê bóng, trọng tài…), sân có thể ghi đè giá (`price_override`)          |

| Route                                              | Việc làm                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET/POST /admin/sport-categories`, `PATCH …/:id`  | Danh mục môn thể thao, kèm số sân đang dùng và ảnh tuỳ chọn (`imageId` trỏ tới `media_files`, trả `image: {id, url}`). Chưa có xoá: ẩn bằng `isActive` |
| `GET/POST /admin/court-amenities`, `PATCH …/:id`   | Tiện ích của sân (tên duy nhất, trùng trả 409 `amenity_name_taken`)                                                                                    |
| `GET/POST /admin/court-services`, `PATCH …/:id`    | Dịch vụ đi kèm (tên duy nhất, trùng trả 409 `service_name_taken`)                                                                                      |
| `GET /admin/courts?q=&categoryId=&status=`         | Danh sách sân (kèm `total`, `active`, `unitCount`, `priceFrom`), lọc theo tên / danh mục / `active` hoặc `hidden`, phân trang `page`, `limit`          |
| `GET/POST /admin/courts`, `GET/PATCH/DELETE …/:id` | Sân, ghi luôn tiện ích, dịch vụ và ảnh. `DELETE` là xoá mềm (`deleted_at`), gỡ ảnh khỏi sân                                                            |

Ảnh của sân dùng thư viện media hiện có: gửi `photos` là mảng `{ id, altText, title, caption }` (id của `media_files`),
thứ tự trong mảng là thứ tự hiện, **ảnh đầu là ảnh bìa** (lưu ở `courts.thumbnail_id`). Backend lưu vào `media_attachments`
(loại `court`, bộ `gallery`), cập nhật `alt_text` / `title` / `caption` của ảnh và tính lại `is_used` cho ảnh thêm hoặc gỡ.
Chỉ nhận ảnh công khai thuộc thư mục `courts` hoặc `other`, chưa xoá, không lỗi xử lý (400 `photo_not_found`).

**Sân chơi và bảng giá.** Gửi `units: [{ id?, name, priceMode, priceTable? }]` (1–50) cùng `priceTable` chung của sân (`null` khi
mọi sân chơi dùng bảng riêng); khi sửa, hai trường này phải đi cùng nhau. Bảng giá là `{ columns: string[], rows: [{ weekdays, startMinute, endMinute, prices }] }`:
`columns[0]` là cột giá gốc "Cố định" (luôn đứng đầu, bắt buộc có giá ở mọi hàng), tối đa 8 cột và 40 hàng; `weekdays` là các thứ
1 (T2) … 7 (CN), lưu dạng mặt nạ bit (T2-CN = 127); giờ tính bằng phút từ 0 giờ (`1440` = hết ngày); hai khung giờ không được chồng
nhau ở cùng một thứ. Ghi theo kiểu thay thế trong một transaction: sân chơi có `id` được giữ nguyên, sân chơi vắng mặt bị xoá, bảng giá
dựng lại. Migration `court_units_and_pricing` chuyển sân cũ thành một sân chơi "Sân 1" dùng bảng giá chung dựng từ giá và giờ mở cũ
(giá cuối tuần khác thì tách T2-T6 và T7-CN) rồi bỏ các cột kích thước, mặt sân, sức chứa, giá và giờ mở.
Ảnh của danh mục (`sport_categories.image_id`, tuỳ chọn): chọn từ thư viện, nhận ảnh công khai đã xử lý xong và chưa xoá ở bất kỳ thư mục nào. Thêm: bỏ trống `imageId` = không có ảnh; sửa: bỏ trống = giữ ảnh, `null` = bỏ ảnh. Ảnh đang làm ảnh danh mục tính là "đang dùng" (không bị dọn rác, không xoá được), hiện ở "nơi đang dùng" (loại `category`, khoá `category-image:<id>`) và gỡ được bằng `detach`.
Mặt sân (`surface`): `artificial_grass`, `natural_grass`, `hard`, `carpet`, `concrete`, `wood`, `clay`, `sand`, `other`.

## Đặt sân thể thao

Đặt giờ theo **sân chơi** (`court_units`, Sân 1 … Sân N) và tính giá từ **bảng giá** của sân (`court_price_*`). Thời gian lưu
bằng ngày + phút từ 0 giờ (giống bảng giá), múi giờ Việt Nam. Bước đặt 30 phút, mỗi khung giờ 1 đến 8 giờ, đặt trước tối đa 90 ngày.

| Bảng                     | Nội dung                                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `court_bookings`         | Đơn đặt sân: mã đơn, người đặt, trạng thái, tổng tiền, cọc, đã thu, hạn thanh toán                                                        |
| `court_booking_slots`    | Từng khung giờ của đơn, **giá chốt lúc đặt**; ràng buộc loại trừ (kiểu range, không cần extension) chặn hai đơn trùng giờ ở cùng sân chơi |
| `court_slot_holds`       | Giữ chỗ tạm 15 phút (cũng có ràng buộc loại trừ); hết hạn thì xoá khi có người xem giờ hoặc đặt                                           |
| `court_booking_payments` | Lần thu / hoàn tiền (`payos`, `sepay`, `bank_transfer`, `cash`...); cổng thanh toán nối ở bước sau                                        |

Giá một khung giờ = với mỗi hàng bảng giá áp dụng cho thứ của ngày đặt: giá (VND/giờ) của cột được chọn × số phút giao nhau.
Ô trống ở cột phụ dùng giá cột gốc ("Cố định") của hàng đó; khung giờ phải nằm trọn trong các hàng (ngoài giờ mở cửa → 400
`outside_open_hours`). Sân chơi `price_mode = own` dùng bảng riêng, ngược lại dùng bảng chung của sân.

| Route                                                     | Ai gọi    | Việc làm                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /courts/:id/availability?date=`                      | công khai | Lưới 30 phút của từng sân chơi: `free`, `booked`, `held`, `past`, kèm giá                                                                                                                                                                                                     |
| `GET /courts/:courtId/units/:unitId/calendar?from=&days=` | công khai | Lưới **ngày × khung giờ (mỗi giờ)** của một sân chơi, mặc định 14 ngày từ hôm nay (như `getTimeslotGridData` của 365sport): mỗi ô có `price` và `state` (`free`, `booked`, `held`, `past`); trả thêm `dates`, `slots`, `columns`. Chỉ khung giờ đã **kết thúc** mới là `past` |
| `GET /admin/partners`                                     | admin     | Đối tác cho ô "Đối tác" (đã xác nhận, hoặc đang sở hữu sân)                                                                                                                                                                                                                   |
| `POST /courts/:id/quote`                                  | công khai | Báo giá một khung giờ (`columnId` tuỳ chọn)                                                                                                                                                                                                                                   |
| `POST /court-bookings/holds/:courtId`                     | khách     | Giữ chỗ 15 phút; `DELETE /court-bookings/holds/:holdId` để bỏ                                                                                                                                                                                                                 |
| `POST /court-bookings`                                    | khách     | Tạo đơn chờ thanh toán (tự huỷ sau 15 phút nếu chưa trả cọc); khách chỉ dùng cột gốc                                                                                                                                                                                          |
| `GET /court-bookings`, `GET …/:code`                      | khách     | Đơn của tôi                                                                                                                                                                                                                                                                   |
| `GET /court-bookings/:code/cancel-preview`                | khách     | Xem trước huỷ: `canCancel`, `refundPercent`, `refundAmount`, `policy` (mốc của chi nhánh), `requestStatus`, `reason`                                                                                                                                                          |
| `POST /court-bookings/:code/cancel`                       | khách     | Đơn chưa thanh toán huỷ ngay (không hoàn tiền); đơn đã thanh toán **gửi yêu cầu huỷ** (`requested: true`) để admin duyệt, khi khung giờ đầu tiên chưa bắt đầu                                                                                                                 |
| `GET/POST /admin/court-bookings`                          | admin     | Danh sách (kèm số đơn theo trạng thái), tạo đơn tại quầy (chọn cột giá, cho phép giờ đã qua)                                                                                                                                                                                  |
| `GET/PATCH /admin/court-bookings/:id`                     | admin     | Chi tiết; đổi trạng thái `confirmed` / `no_show` (hoàn thành qua Trả sân), ghi chú nội bộ                                                                                                                                                                                     |
| `GET /court-bookings/:code/check-in-code`                 | khách     | Mã nhận sân (8 ký tự) và nội dung QR `SPORT365:<mã đơn>:<mã>` của đơn đã xác nhận, kèm `validFrom` / `validUntil`                                                                                                                                                             |
| `POST /admin/court-bookings/:id/check-in`                 | admin     | Nhận sân; body `{ code?, force? }`. `force` bỏ qua khung giờ để sửa sai sót                                                                                                                                                                                                   |
| `POST /admin/court-bookings/check-in-scan`                | admin     | Nhận sân bằng nội dung QR `{ payload }`; luôn phải trong khung giờ                                                                                                                                                                                                            |
| `POST /admin/court-bookings/:id/check-out`                | admin     | Trả sân (phải nhận sân trước); đơn chuyển sang `completed`                                                                                                                                                                                                                    |
| `POST /admin/court-bookings/:id/collect`                  | admin     | Ghi nhận thu tiền; đủ cọc thì đơn chuyển sang `confirmed`                                                                                                                                                                                                                     |
| `POST /admin/court-bookings/:id/cancel`                   | admin     | Huỷ trực tiếp; body `{ reason?, refundAmount? }` (bỏ trống = tiền hoàn theo chính sách, sửa được từ 0 đến số đã thu). Trả `refundDue`                                                                                                                                         |
| `POST /admin/court-bookings/:id/cancel-request/approve`   | admin     | Duyệt yêu cầu huỷ: huỷ thật, hoàn theo chính sách tại lúc duyệt, giải phóng giờ; body `{ note? }`                                                                                                                                                                             |
| `POST /admin/court-bookings/:id/cancel-request/reject`    | admin     | Từ chối yêu cầu huỷ, đơn giữ nguyên, khách gửi lại được; body `{ note? }`                                                                                                                                                                                                     |
| `GET /admin/court-refunds?status=&q=`                     | admin     | Khoản hoàn tiền (`pending` mặc định, `done`, `all`), kèm `pendingCount` và `pendingAmount`                                                                                                                                                                                    |
| `POST /admin/court-refunds/:id/complete`                  | admin     | Xác nhận đã hoàn tiền `{ method: cash \| bank_transfer, note? }`; không xử lý hai lần (`refund_already_done`)                                                                                                                                                                 |

**Đối tác → Chi nhánh → Sân.** Luồng đặt sân theo 365sport: đối tác (`partners`) → chi nhánh = sân thể thao (`courts`, cột `partner_id`
cho phép trống, `GET /admin/courts?partnerId=<uuid|none>` lọc theo đối tác) → sân = sân chơi (`court_units`) → lưới khung giờ. Sân chưa gán
đối tác (`partner_id` trống) vẫn đặt được.

**Nhận sân và trả sân** (theo `OrderLifecycleService` của 365sport). Chỉ đơn `confirmed` (đã thanh toán), chưa huỷ, chưa vắng mặt, chưa
nhận sân mới nhận sân được, trong khoảng từ 30 phút trước khung giờ đầu tiên đến hết khung giờ cuối. Trả sân đặt `checked_out_at` và chuyển
đơn sang `completed`. Không đánh dấu `no_show` được khi đã nhận sân. Mã nhận sân là HMAC-SHA256 của mã đơn (khoá `JWT_SECRET`) lấy 8 ký tự
in hoa. Lỗi: `not_paid`, `booking_cancelled`, `booking_no_show`, `already_checked_in`, `already_checked_out`, `too_early`, `too_late`,
`not_checked_in`, `check_in_code_invalid`, `qr_invalid`.

**Chính sách huỷ và hoàn tiền** (theo `OrderCancelRequestService`, `OrderCancellationService` và `customerCancelRefundPercent` của 365sport).
Chi nhánh (sân thể thao) cấu hình `courts.cancellation_tiers`: `[{ hoursBefore, refundPercent }]` (tối đa 10 mốc, không trùng số giờ). Khi huỷ,
hệ thống chọn mốc có `hoursBefore` lớn nhất mà số giờ còn lại tới khung giờ đầu tiên vẫn đạt; huỷ muộn hơn mọi mốc thì hoàn 0%; chưa cấu hình
mốc nào thì hoàn 70%. Tiền hoàn = số đã thu × phần trăm. Khách không tự huỷ ngay mà gửi yêu cầu (`cancel_request_status`: `pending`, `approved`,
`rejected`); admin duyệt thì huỷ thật và tính hoàn **tại lúc duyệt**. Khoản hoàn ghi thành giao dịch `refund` ở `court_booking_payments`
(`status = pending`, `method` trống) cho đến khi nhân viên xác nhận đã hoàn bằng tiền mặt hoặc chuyển khoản. Lỗi: `cancel_request_pending`,
`cancel_not_allowed`, `no_cancel_request`, `refund_too_much`, `refund_already_done`.

Mã lỗi hay gặp: `slot_taken` (đã có người đặt), `slot_held` (người khác đang giữ), `slot_in_past`, `outside_open_hours`,
`cancel_too_late`. Cọc hiện là 100% tổng tiền (`DEPOSIT_PERCENT`), cấu hình theo sân sẽ làm cùng bước thanh toán.

### Kiểm thử đầu cuối luồng đặt sân

`npm run e2e:booking` chạy cả luồng qua API thật của backend đang chạy: báo giá, đặt sân, giới hạn 20 giây theo IP,
chống đặt trùng, phân quyền (khách khác, khách gọi API admin, chưa đăng nhập), đơn chờ quá hạn tự nhả khung giờ,
thu tiền, xin huỷ và duyệt, hoàn tiền, đổi giờ một lần, nhận và trả sân, khách vãng lai và webhook Pay2S. Mất khoảng
2 phút (có một lần chờ 21 giây thật để kiểm tra hết thời gian chờ).

- **Chỉ chạy trên máy này**: script từ chối nếu `DATABASE_URL` không trỏ vào `localhost` hoặc `127.0.0.1`.
- Tự tạo một admin và hai khách tạm (OTP chế độ dev, `OTP_MODE=dev`), mọi đơn mang tên "E2E ...", rồi **dọn sạch ở
  cuối kể cả khi lỗi**. Chạy bị ngắt giữa chừng (Ctrl+C, bị dừng) thì có thể còn sót dữ liệu tên "E2E ..."; xoá bằng SQL
  theo tên đó.
- Biến tuỳ chọn: `API_URL` (mặc định `http://127.0.0.1:4000`), `E2E_COURT` (mã sân, mặc định 4).
- Bước webhook ngân hàng cần backend đang chạy có `PAY2S_WEBHOOK_TOKEN` (≥ 16 ký tự) và script được chạy với **cùng**
  giá trị; không có thì bước này bị bỏ qua.

Hai kịch bản bổ sung dùng chung cách chạy và quy tắc an toàn ở trên (thư viện dùng chung `scripts/e2e/lib.mjs`):

- `npm run e2e:extras` (~30 giây): dịch vụ chọn lúc đặt; mã giảm giá (áp, giới hạn lượt, trả lượt khi đơn quá hạn tự huỷ, mã
  không tồn tại); gói nhiều buổi (bán gói, dùng gói, phần vượt gói trả tiền, hết buổi, gói của khách khác); huấn luyện viên (giá
  theo giờ, trùng giờ trả 409, giờ khác thuê được).
- `npm run e2e:concurrency` (~2 phút): 12 khách đặt MỘT khung giờ cùng lúc chỉ một người thành công và database chỉ có một đơn
  giữ khung giờ đó; 12 đơn tại quầy cùng lúc; mã giảm giá giới hạn 1 lượt và gói còn 1 buổi bị dùng song song; webhook Pay2S gửi
  trùng 10 lần song song (cần `PAY2S_WEBHOOK_TOKEN` như trên); đăng nhập sai liên tục bị chặn. Các đường dẫn đặt sân vãng lai
  và đăng nhập giới hạn 20 lượt mỗi phút mỗi IP nên kịch bản tự chờ tới khi hết giới hạn của lần chạy trước (tối đa 75 giây
  mỗi lần).
- `npm run e2e:partner` (~10 giây): khu đối tác của chủ sân: khách và admin không vào được (403), mỗi đối tác chỉ thấy và sửa
  sân của mình (sân đối tác khác trả 404), sửa tên, mô tả, giá, ẩn hiện nhưng không tự đổi chủ sở hữu, đơn tại quầy (tính tiền
  đúng, bỏ qua trường chỉ admin dùng, trùng giờ trả 409), nhận và trả sân, gói hết hạn bị khoá 402. Tự tạo 3 đối tác, 2 sân và
  tài khoản "E2E ..." rồi xoá ở cuối.

## Upload ảnh và tài liệu (đang làm)

Bảng `media_files` là nơi lưu metadata của mọi tệp (ảnh, video, tài liệu); gắn tệp vào phòng, bài viết…
qua `media_attachments`. Các cột cho hệ thống upload (migration `20261118000000_media_files_upload`):

| Cột                                                | Ý nghĩa                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `disk`                                             | `public` (phòng, bài viết, tiện ích, dịch vụ, banner, ảnh đại diện, khác) / `private` (KYC, hợp đồng, pháp lý, file xuất) |
| `folder`                                           | Thư mục theo loại: `rooms`, `courts`, `posts`, `amenities`, `kyc`, `contracts`…                                           |
| `job_id`, `status`                                 | Job BullMQ và trạng thái `processing` / `completed` / `failed` (dòng cũ: `completed`)                                     |
| `path` / `path_large`, `path_medium`, `path_thumb` | File gốc / bản WebP 1200, 768, 400px (srcset)                                                                             |
| `alt_text`, `title`, `caption`                     | SEO ảnh: thẻ alt, title, figcaption                                                                                       |
| `ocr_data`                                         | Kết quả quét QR / OCR giấy tờ: dữ liệu cá nhân, ràng buộc chỉ cho `disk = private`                                        |
| `is_used`                                          | `true` khi đã gắn vào phòng, bài viết… hoặc làm ảnh chia sẻ; `false` = ảnh vừa tải lên, chưa dùng (để dọn ảnh rác)        |
| `error_message`                                    | Lý do lỗi khi `status = failed`                                                                                           |

API thư viện ảnh công khai (chỉ admin, xem chi tiết ở `/docs`):

| API                                                                              | Việc làm                                                                                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /media/images`                                                             | Tải một ảnh (bất đồng bộ): trả ngay `jobId`, worker nén WebP 3 cỡ                                                                                       |
| `GET /media`                                                                     | Danh sách: lọc `status` (all, used, unused, processing, failed, trash), `folder`, `direct=1` (chỉ ảnh ngay trong thư mục), `q`, phân trang; kèm `stats` |
| `GET /media/:id`                                                                 | Trạng thái xử lý và URL 3 cỡ (giao diện gọi lặp tới khi `completed`)                                                                                    |
| `GET /media/:id/usage`                                                           | Nơi ảnh đang được dùng (phòng, sân thể thao, bài viết, ảnh chia sẻ SEO)                                                                                 |
| `PATCH /media/:id`                                                               | Sửa alt, title, caption                                                                                                                                 |
| `DELETE /media/:id`                                                              | Chuyển ảnh chưa dùng vào thùng rác (409 `media_in_use` nếu đang dùng, `media_processing` nếu worker đang xử lý)                                         |
| `POST /media/:id/detach`                                                         | Gỡ ảnh khỏi các nơi đã chọn (khoá lấy từ `usage`); ảnh bìa tự chuyển sang ảnh kế tiếp                                                                   |
| `POST /media/bulk-delete`, `bulk-restore`, `bulk-purge`                          | Xoá (vào thùng rác), khôi phục, xoá hẳn nhiều ảnh; ảnh không làm được bị bỏ qua kèm lý do                                                               |
| `POST /media/trash/empty`                                                        | Làm rỗng thùng rác (tối đa 1000 ảnh mỗi lần)                                                                                                            |
| `POST /media/variants`                                                           | Tạo thêm cỡ ảnh máy tính (1920px), máy tính bảng (1024px), điện thoại (640px) cho ảnh đã có                                                             |
| `POST /media/cleanup`                                                            | Chạy dọn rác ngay (`dryRun` mặc định `true`: chỉ đếm)                                                                                                   |
| `GET/POST /media/folders`, `POST …/ensure`, `POST …/bulk-delete`, `DELETE …/:id` | Cây thư mục lồng nhau (tối đa 6 cấp), tạo, đảm bảo chuỗi thư mục, xoá thư mục rỗng                                                                      |

Khi lưu ảnh phòng hoặc sân, backend đặt `rooms.thumbnail_id` / `courts.thumbnail_id` (ảnh đầu) và tính lại `is_used` cho ảnh được thêm hoặc gỡ.
`media_folders` có cột `disk` (`public` / `private`) và được nạp sẵn các thư mục gốc (migration `media_folders_disk_and_seed`).

**Thư mục lồng nhau:** thư mục ảnh công khai có quan hệ cha - con (`media_folders.parent_id`), tối đa 6 cấp. `name` là đoạn
đường dẫn không dấu (`phong-deluxe`), `label` là tên hiển thị có dấu (migration `media_folders_label`). `media_files.folder` lưu
đường dẫn đầy đủ (`courts/san-7-nguoi`) và chính nó nằm trong URL ảnh
(`media.datgio.vn/courts/san-7-nguoi/2026/11/ten-anh-3f2a9c1b.webp`). Thư mục gốc hệ thống (`rooms`, `courts`, `posts`…) luôn có
và không xoá được; thư mục tự tạo chỉ xoá được khi rỗng và không còn thư mục con. Ảnh của sân chỉ nhận từ thư mục `courts`
(và con của nó) hoặc `other`.

**Thùng rác và dọn rác:** xoá ảnh là xoá mềm (`deleted_at`, khôi phục được, giữ 30 ngày). Worker chạy dọn rác lúc 3 giờ sáng:
đánh dấu lỗi ảnh kẹt "đang xử lý" quá 60 phút, chuyển ảnh chưa dùng quá 24 giờ vào thùng rác, xoá hẳn ảnh trong thùng rác quá
30 ngày và file gốc thừa trong `tmp/`.

Ảnh đại diện lấy nhanh không cần JOIN: `rooms.thumbnail_id` và `posts.featured_image_id` trỏ tới `media_files`
(`ON DELETE SET NULL`). SEO trang (meta title, canonical…) nằm ở `seo_metas`, không thêm cột vào `rooms` / `posts`.

Giữ lại từ trước cho form đặt phòng cũ: `POST /media/cccd` (tải ảnh CCCD của booking, riêng tư, không có URL công khai) và `GET /media/private` (xem lại ảnh đó). Chưa làm (có ở dự án 365home, không cần cho sân thể thao): đọc CCCD bằng QR hoặc OCR, tài liệu và thư mục riêng tư, link ký tên, watermark.

## Cấu trúc

```
backend/
├── prisma/migrations/    # Prisma Migrate: 0_init = schema 365home v3, rồi các thay đổi sau đó
├── prisma/schema.prisma  # Model Prisma sinh từ database (npm run db:pull)
├── prisma.config.ts
├── scripts/seed-staff.ts # Tạo tài khoản users + role để thử đăng nhập
└── src/
    ├── main.ts           # helmet, Swagger, trust proxy, log pino
    ├── app.module.ts     # Config, throttler, guard toàn cục (JWT → @Kinds)
    ├── config/env.ts     # Biến môi trường (zod), dừng ngay nếu sai
    ├── prisma/           # PrismaService (adapter pg)
    ├── common/           # @Public / @Kinds / @CurrentUser, lỗi API, kiểm tra body (zod), giới hạn số lần thử
    ├── auth/             # Đăng nhập khách (OTP, mật khẩu, đăng ký), nhân viên, JWT
    ├── rooms/            # API quản trị: loại phòng, tiện ích, chi nhánh, phòng (chỉ admin)
    ├── courts/           # API quản trị: danh mục môn, tiện ích, dịch vụ, sân thể thao (chỉ admin)
    └── generated/prisma/ # Prisma Client (tự sinh, không commit)
```

Body request kiểm tra bằng zod (`ZodBody`), Swagger lấy schema từ chính các schema zod đó
(`z.toJSONSchema`), nên không dùng `class-validator` / `class-transformer`.

## Package sẽ cài khi làm tới tính năng

Chưa cài vì chưa dùng (quy tắc repo: chỉ thêm package khi thật sự cần, nêu lý do trong PR).

| Tính năng                                                          | Package                                                                                                  |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Chat, game caro / tiến lên, cập nhật trạng thái phòng              | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`                                          |
| Hàng đợi: gửi FCM / Zalo ZNS, tạo ảnh thu nhỏ, gửi lại khi lỗi     | `@nestjs/bullmq`, `bullmq`, `ioredis` (thêm Redis vào Docker Compose); chuyển bộ đếm giới hạn sang Redis |
| Việc định kỳ: nhắc check-in, huỷ giữ chỗ hết hạn, đối soát đối tác | `@nestjs/schedule`                                                                                       |
| Gọi API ngoài: PayOS, SePay, TTLock, Zalo ZNS                      | `@nestjs/axios`, `axios`; PayOS có SDK `@payos/node`                                                     |
| Thông báo đẩy                                                      | `firebase-admin`                                                                                         |
| Tải và xử lý ảnh (bảng `media_files`)                              | `@aws-sdk/client-s3` (S3 / Cloudflare R2 / MinIO), `sharp` (bản thumb / card / wide / og)                |
| Giờ Việt Nam khi hiển thị (database lưu UTC)                       | `date-fns`, `@date-fns/tz`                                                                               |
| ID dạng ULID (phòng, bài viết)                                     | `ulid` (UUID dùng sẵn `crypto.randomUUID()`)                                                             |
| Slug tiếng Việt cho SEO                                            | `slugify`                                                                                                |
| Gửi email (bảng `email_settings`)                                  | `nodemailer`, `@types/nodemailer`                                                                        |
| Tìm kiếm không dấu                                                 | Bật extension `unaccent`, `pg_trgm` trong PostgreSQL                                                     |
| Phân quyền phức tạp (theo chi nhánh, theo đối tác)                 | Tự viết guard theo `roles` / `permissions`, hoặc `@casl/ability`                                         |
| Theo dõi lỗi production (tuỳ chọn)                                 | `@sentry/nestjs`                                                                                         |
