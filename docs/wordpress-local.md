# WordPress chạy trên máy (để phát triển & test)

WordPress thật + Yoast SEO + mu-plugin của dự án, chạy bằng PHP (≥ 8.1, có `pdo_sqlite`) và
**SQLite** — không cần MySQL hay Docker. Laravel Herd trên Windows đã có sẵn PHP phù hợp.

Mọi thứ nằm trong `wordpress/local/` (thư mục `site/`, `dl/` đã được gitignore).

## Dựng lần đầu

Chạy trong Git Bash, từ thư mục gốc dự án. `MSYS_NO_PATHCONV=1` để Git Bash không đổi
`/blog/%postname%/` thành đường dẫn Windows.

```bash
export MSYS_NO_PATHCONV=1 && cd wordpress/local && mkdir -p dl site
```

Tải WP-CLI, WordPress (tiếng Việt), plugin SQLite và Yoast SEO từ nguồn chính thức:

```bash
curl -sSL -o dl/wp-cli.phar https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar && curl -sSL -o dl/wp.zip https://vi.wordpress.org/latest-vi.zip && curl -sSL -o dl/sqlite.zip https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip && curl -sSL -o dl/yoast.zip https://downloads.wordpress.org/plugin/wordpress-seo.latest-stable.zip
```

Giải nén bằng PHP (tránh lỗi đường dẫn dài của `tar` trên Windows):

```bash
php -r '$z=new ZipArchive; $z->open("dl/wp.zip"); $z->extractTo("dl/x"); $z->close(); foreach(["sqlite","yoast"] as $n){ $z->open("dl/$n.zip"); $z->extractTo("dl/x/wordpress/wp-content/plugins/"); $z->close(); }' && cp -r dl/x/wordpress/. site/
```

Cấu hình SQLite, `wp-config.php`, router cho `php -S`:

```bash
php setup.php && mkdir -p site/wp-content/database
```

Cài đặt (đổi mật khẩu admin theo ý bạn):

```bash
php dl/wp-cli.phar --path=site core install --url=http://localhost:8881 --title="365home" --admin_user=admin --admin_password="doi-mat-khau" --admin_email=admin@365home.test --skip-email
```

Bật Yoast, đặt permalink đúng chuẩn dự án, cài mu-plugin:

```bash
php dl/wp-cli.phar --path=site plugin activate wordpress-seo && php dl/wp-cli.phar --path=site rewrite structure '/blog/%postname%/' --category-base='blog/category' --tag-base='blog/tag' && cp -r ../mu-plugins/. site/wp-content/mu-plugins/
```

Khai báo kết nối tới Next.js (`site/nextjs-config.php`, secret giống `.env.local`):

```php
<?php
define( 'NEXTJS_URL', 'http://localhost:3000' );
define( 'NEXTJS_REVALIDATE_SECRET', '...WORDPRESS_REVALIDATE_SECRET...' );
define( 'NEXTJS_PREVIEW_SECRET', '...WORDPRESS_PREVIEW_SECRET...' );
define( 'NEXTJS_API_KEY', '...WORDPRESS_API_KEY...' );
```

Dữ liệu mẫu (12 bài tiếng Việt, chuyên mục, thẻ, ảnh, meta Yoast, 1 bài noindex, 1 bài đổi slug):

```bash
php dl/wp-cli.phar --path=site eval-file seed.php
```

## Chạy

`npm run dev` (ở thư mục gốc dự án) **tự bật** WordPress này trước khi chạy Next.js, khi `WORDPRESS_URL` trỏ vào
localhost và đã dựng `wordpress/local/site`; tắt dev server thì WordPress tắt theo. WordPress đang chạy sẵn thì
không bật thêm. Chỉ chạy Next.js: `npm run dev:next`.

Bật tay (vd để mở WP Admin khi không chạy Next.js), trong `wordpress/local`:

```bash
php -S localhost:8881 -t site router.php
```

- WP Admin: <http://localhost:8881/wp-admin/>
- Trong `.env.local` của Next: `WORDPRESS_URL=http://localhost:8881` và `NEXT_IMAGE_ALLOW_LOCAL_IP=true`
- Xem trước bản nháp: tạo Application Password rồi điền `WORDPRESS_APP_USER` / `WORDPRESS_APP_PASSWORD`

```bash
php dl/wp-cli.phar --path=site user application-password create admin nextjs-preview --porcelain
```

## Lưu ý

- `php -S` chỉ xử lý **một request mỗi lúc**: `next build` gọi song song nên chậm hơn WordPress thật.
- `WP_ENVIRONMENT_TYPE` là `local`: Yoast không lưu indexable (giống staging). mu-plugin đã vá lỗi
  Yoast trả SEO giống nhau cho mọi bài trong request danh sách ở môi trường này.
- Sau khi sửa file trong `wordpress/mu-plugins/`, copy lại vào `site/wp-content/mu-plugins/`.
