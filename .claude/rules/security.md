# Bảo mật và bí mật

## Biến môi trường

- Biến phía server đọc **chỉ** qua `src/config/env.ts` (`import "server-only"`). Không import file này từ
  Client Component và không đọc `process.env` rải rác.
- Ngoại lệ được đọc `process.env` trực tiếp (vì không import được module `server-only` hoặc alias `@/`,
  hoặc là biến công khai). Không thêm ngoại lệ mới nếu chưa ghi vào đây:
  - `src/proxy.ts` (`NEXTAUTH_SECRET`) và `src/instrumentation.ts` (`NEXT_RUNTIME`, `NEXT_PHASE`):
    chạy ngoài môi trường React Server.
  - Thư viện `next-auth` tự đọc `NEXTAUTH_URL` (code của mình không đọc biến này).
  - `next.config.ts` và `src/services/wordpress/build-redirects.ts`: chạy trước khi Next khởi động.
  - `scripts/dev.mjs` (`npm run dev`): đọc `WORDPRESS_URL` từ biến môi trường / file `.env*` để tự bật WordPress
    local; chỉ đọc đúng biến này, không ghi vào môi trường của Next.js.
  - Biến `NEXT_PUBLIC_*` (`src/config/site.ts`, component client) và `NODE_ENV`.
- `src/instrumentation.ts` gọi `assertProductionEnv()` khi chạy production (`next start`): thiếu biến bắt buộc,
  còn giá trị mẫu `change-me...` hoặc `NEXTAUTH_SECRET` < 32 ký tự thì server **dừng ngay**. Lúc build và
  dev không kiểm tra (CI build không có `.env.local`). Thêm biến bắt buộc mới thì thêm vào `REQUIRED` trong `env.ts`.
- Biến cho trình duyệt phải bắt đầu bằng `NEXT_PUBLIC_` và **không bao giờ** chứa bí mật.
- Thêm biến mới: cập nhật `src/config/env.ts`, `.env.example` (kèm chú thích tiếng Việt, giá trị mẫu vô hại)
  và bảng "Biến môi trường" trong README.
- `.env*` bị git bỏ qua (trừ `.env.example`). Không in, không log, không dán giá trị thật vào commit,
  issue, PR hay phản hồi. Không đọc `.env.local` nếu không cần.

## Đăng nhập và admin

- Đăng nhập (khách, đối tác, admin) đi qua backend NestJS bằng NextAuth (`src/features/auth/auth-options.ts`).
  Phiên là JWT của NextAuth trong cookie `httpOnly` mã hoá bằng `NEXTAUTH_SECRET` (≥ 32 ký tự), chứa token
  của backend. **Không** đưa access / refresh token vào `session` (callback `session` chỉ trả `account`),
  không lưu token hay thông tin đăng nhập vào `localStorage`.
- Gọi backend chỉ từ server qua `src/services/backend/` (`backendFetch`); không gọi backend thẳng từ trình duyệt.
- Mọi trang và Server Action của admin phải kiểm tra đăng nhập bằng `requireAdmin()`
  (`src/features/auth/session.ts`, yêu cầu `kind = admin`); `src/proxy.ts` chỉ là lớp chặn sớm,
  **không thay thế** kiểm tra trong code.
- So sánh bí mật bằng `safeEqual` trong `src/lib/security.ts` (chống timing attack), không dùng `===`.
- Thêm Server Action mới ở `src/app/admin/actions.ts`: gọi `requireAdmin()` ở **đầu** hàm và validate đầu vào.

## WordPress

- Mọi request tới WordPress gửi kèm `WORDPRESS_API_KEY`; REST API chỉ trả dữ liệu cho server Next.js.
  Không thêm đường gọi WordPress bỏ qua `wpFetch`.
- Webhook `/api/revalidate` (header `x-revalidate-secret`) và Draft Mode `/api/draft` (tham số `secret`)
  xác thực bằng `safeEqual`. Giữ nguyên bước xác thực này khi sửa route.
- Nội dung HTML từ WordPress là **dữ liệu không tin cậy**: chỉ render qua các hàm đã có
  (`rewriteWpUrls`, `html.ts`); không thêm `dangerouslySetInnerHTML` với dữ liệu mới nếu chưa làm sạch.

## Phụ thuộc

- Chỉ thêm package khi thật sự cần và nêu lý do trong PR; ưu tiên thứ đã có (shadcn/Radix, Motion).
- Sau khi đổi `package.json`, chạy `npm install` để cập nhật `package-lock.json` và commit cả hai.
