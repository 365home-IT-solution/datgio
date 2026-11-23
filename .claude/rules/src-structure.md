---
paths:
  - "src/**"
---

# Cấu trúc `src/` và nơi đặt file

```
src/
├── app/            Route (App Router). (client) = website công khai, (partner) = khu đối tác,
│                   admin/ = quản trị, api/ = webhook
├── components/     Component DÙNG CHUNG: ui/ (shadcn), motion/, video/, site/ (header, footer,
│                   site-modal, copy-button), seo/, form/ (FloatingField, FieldGroup, FieldErrors, FormStep,
│                   ImagePicker, QuantityStepper, PillButton), providers.tsx
├── features/       Code theo nghiệp vụ: admin/components, auth, blog/components, seo, search,
│                   account (đăng nhập / đăng ký khách, menu tài khoản), booking (lịch đặt
│                   phòng, thanh toán), room (trang chi tiết phòng),
│                   partner (components/ = trình đăng chỗ ở, dashboard/ = khu quản lý)
├── services/       Gọi dịch vụ ngoài: wordpress/, backend/ (API NestJS), geocoding/
├── config/         env.ts, site.ts
├── constants/      routes.ts, site-pages.ts
├── types/          Kiểu TypeScript dùng chung (wordpress.ts, auth.ts, next-auth.d.ts)
├── lib/            Tiện ích thuần: utils.ts (cn), security.ts, load-script.ts, browser-storage.ts, image.ts,
│                   phone.ts (chuẩn hoá / định dạng số điện thoại)
├── hooks/          Hook dùng chung
└── proxy.ts        Chặn sớm /admin khi chưa đăng nhập admin (Next.js 16: proxy thay cho middleware)
```

## Quyết định đặt file

| Việc                                                 | Đặt ở                                           |
| ---------------------------------------------------- | ----------------------------------------------- |
| Component chỉ dùng cho **một route**                 | Cạnh `page.tsx` của route (vd `login-form.tsx`) |
| Component/logic của **một nghiệp vụ** (blog, admin…) | `src/features/<nghiệp-vụ>/`                     |
| Component dùng ở **nhiều nghiệp vụ**                 | `src/components/<miền>/`                        |
| Gọi WordPress / API ngoài                            | `src/services/<tên>/`                           |
| Biến môi trường, thông tin site                      | `src/config/`                                   |
| Đường dẫn, danh sách tĩnh                            | `src/constants/`                                |
| Kiểu dùng chung ≥ 2 nơi                              | `src/types/`                                    |
| Hàm thuần không phụ thuộc nghiệp vụ                  | `src/lib/`                                      |

- `src/components/ui/` **chỉ** chứa component sinh từ shadcn/ui (`npx shadcn add <tên>`, style `radix-nova`).
  Không sửa tay trừ khi bắt buộc; component tự viết đặt ở thư mục theo miền.
- Thêm trang nghiệp vụ mới do Next.js dựng (sản phẩm, liên hệ…) → thêm vào `src/constants/site-pages.ts`
  để vào sitemap, và tạo mục "SEO trang" tương ứng trong WordPress.
- Thêm đường dẫn → `src/constants/routes.ts`, đừng viết cứng chuỗi URL rải rác.
- **Tên thư mục route luôn viết tiếng Anh** (vd `/partner/listings/`). URL **đã có trên 365home.vn** bằng tiếng
  Việt thì vẫn giữ URL đó để không hỏng link/SEO, nhưng thư mục đặt tiếng Anh và thêm một dòng vào
  `src/constants/legacy-paths.ts` (vd `/dang-nhap` → thư mục `login`, `/dang-ky-hop-tac` → `become-a-partner`):
  `next.config.ts` tự sinh rewrite (URL tiếng Việt → thư mục) và redirect 308 (thư mục → URL tiếng Việt).
  Trong code luôn dùng URL công khai qua `routes.ts`. Không tự đặt slug tiếng Việt mới.

## Quy ước code

- Import bằng alias `@/` (`@/services/wordpress/api`), không dùng `../../..`. Import cùng thư mục dùng `./`.
- Không tạo file `index.ts` chỉ để re-export (barrel); import thẳng từ file nguồn.
- Một component một file, tên file `kebab-case.tsx`, component `PascalCase`.
- Mặc định là Server Component. Chỉ thêm `"use client"` khi thật sự cần state, effect hoặc sự kiện trình duyệt,
  và đặt ranh giới client càng sâu càng tốt.
- Class Tailwind dùng `cn()` từ `@/lib/utils`. Màu và khoảng cách lấy từ token trong `src/app/globals.css`.
- Website công khai, khu đối tác và khu admin dùng chung font (`brandFont`) và màu xanh thương hiệu.
- Di chuyển file bằng `git mv` để giữ lịch sử, rồi cập nhật import và README (mục Kiến trúc).
