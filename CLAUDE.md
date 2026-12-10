@AGENTS.md

# 365home — hướng dẫn cho AI agent (Claude)

Next.js 16 (App Router, Cache Components) + WordPress headless chỉ quản lý **bài viết + SEO**.
Dữ liệu nghiệp vụ (tài khoản, đặt phòng…) thuộc **backend NestJS** trong `backend/` (PostgreSQL, schema 365home v3);
Next.js đăng nhập qua backend để lấy JWT rồi gọi API kèm `Authorization: Bearer`, không đọc database trực tiếp. Tổng quan kiến trúc: [README.md](README.md),
backend: [backend/README.md](backend/README.md).

Các quy tắc chi tiết nằm trong `.claude/rules/` và được nạp tự động:

| File                                                           | Nội dung                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [git-workflow.md](.claude/rules/git-workflow.md)               | Nhánh việc → `dev` → `main`, issue, commit, PR, những việc không được làm |
| [src-structure.md](.claude/rules/src-structure.md)             | Đặt file ở đâu trong `src/`, quy ước import                               |
| [wordpress-and-cache.md](.claude/rules/wordpress-and-cache.md) | Gọi WordPress, `"use cache"`, revalidate, SEO                             |
| [security.md](.claude/rules/security.md)                       | Biến môi trường, secret, admin, server-only                               |
| [ui-design.md](.claude/rules/ui-design.md)                     | Quy tắc giao diện: không dùng chấm tròn trang trí, dùng component có sẵn  |

## Lệnh thường dùng

| Lệnh                              | Việc làm                                       |
| --------------------------------- | ---------------------------------------------- |
| `npm run dev`                     | Dev server (Turbopack), tự bật WordPress local |
| `npm run lint`                    | ESLint                                         |
| `npm run typecheck`               | Sinh route types + `tsc --noEmit`              |
| `npm run format:check`            | Kiểm tra Prettier (chạy trước khi mở PR)       |
| `npm run format`                  | Prettier (kèm sắp xếp class Tailwind)          |
| `npm run build`                   | Build production                               |
| `cd backend && npm run start:dev` | Backend NestJS (cần `npm run db:up` trước)     |

Trước khi mở PR phải chạy xong **lint, typecheck, format:check, build** và ghi kết quả vào mô tả PR.

`npm run build` cần WordPress truy cập được. Nếu `.env.local` trỏ tới WordPress không chạy, build sẽ lỗi
`ECONNREFUSED` (không phải lỗi của code): tạm đổi tên `.env.local` để build như CI (khi đó `WORDPRESS_URL`
để trống, site chạy với dữ liệu rỗng), rồi **đổi tên lại**.

## Nguyên tắc làm việc

1. **Đọc trước khi viết.** Next.js 16 khác bản bạn biết: đọc `node_modules/next/dist/docs/` cho API định dùng
   (cache, `proxy.ts`, `cacheLife`, `updateTag`...) và tuân theo cảnh báo deprecated.
2. **Một việc một PR.** Mỗi thay đổi có issue riêng, nhánh riêng, PR riêng. Không gộp việc không liên quan.
3. **Thay đổi nhỏ, đúng chỗ.** Không refactor, đổi tên hay định dạng lại code ngoài phạm vi yêu cầu.
4. **Kiểm chứng rồi mới báo xong.** Chạy lệnh thật, đọc kết quả; không suy đoán "chắc là chạy".
5. **Hỏi khi chưa rõ** thay vì tự quyết các việc không thể hoàn tác (xoá nhánh, ghi đè lịch sử, đổi cài đặt repo).
6. **Ngôn ngữ:** giao diện, thông báo lỗi, tài liệu, bình luận trong code viết **tiếng Việt**; tên biến, hàm,
   file, commit, tên nhánh viết **tiếng Anh**. Chỉ comment khi cần giải thích _vì sao_.
7. **Định dạng:** Prettier (`printWidth` 100, dấu nháy kép, `trailingComma: all`). Không sắp xếp class Tailwind
   bằng tay — để `npm run format` làm.
