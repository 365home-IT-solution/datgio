#!/usr/bin/env bash
# Cài WordPress (chỉ quản lý bài viết và SEO) trên VPS, cùng domain với website. Chạy MỘT LẦN bằng tài khoản deploy:
#
#   bash scripts/setup-wordpress.sh
#
# - WordPress chạy trong Docker (cổng nội bộ 127.0.0.1:9200), database SQLite, không đụng các database đang có.
# - Nginx chỉ chuyển /wp-admin, /wp-login.php, /wp-json, /wp-includes, /wp-content, /wp-cron.php cho WordPress;
#   mọi đường dẫn khác vẫn vào Next.js. Script hỏi mật khẩu sudo khi sửa Nginx và tự khôi phục nếu cấu hình lỗi.
# - Khoá kết nối đọc từ web.env của website, không in ra màn hình.
# Chạy lại an toàn: bỏ qua phần đã có.
set -euo pipefail

DOMAIN="${DOMAIN:-local.datgio.vn}"
APP_DIR="${APP_DIR:-$HOME/apps/datgio-test}"
WEB_PROCESS="${WEB_PROCESS:-datgio-test-web}"
WP_DIR="${WP_DIR:-$HOME/apps/datgio-wordpress}"
WP_PORT="${WP_PORT:-9200}"
CONTAINER="${CONTAINER:-datgio-wp}"
SITE_FILE="${SITE_FILE:-/etc/nginx/sites-enabled/$DOMAIN}"
IMAGE="wordpress:php8.3-apache"
CLI_IMAGE="wordpress:cli-php8.3"
WEB_ENV="$APP_DIR/shared/web.env"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
HTML="$WP_DIR/html"

step() { printf '\n==> %s\n' "$1"; }
die() { printf 'LỖI: %s\n' "$1" >&2; exit 1; }

command -v docker >/dev/null || die "Chưa có Docker."
[ -f "$WEB_ENV" ] || die "Không thấy $WEB_ENV."
[ -f "$SITE_FILE" ] || die "Không thấy cấu hình Nginx $SITE_FILE."
[ -d "$REPO_DIR/wordpress/mu-plugins" ] || die "Không thấy wordpress/mu-plugins cạnh script."

env_value() { grep -E "^$1=" "$WEB_ENV" | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'; }
php_string() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e "s/'/\\\\'/g"; }
random_hex() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

step "Đọc khoá kết nối từ web.env"
REVALIDATE="$(env_value WORDPRESS_REVALIDATE_SECRET)"
PREVIEW="$(env_value WORDPRESS_PREVIEW_SECRET)"
API_KEY="$(env_value WORDPRESS_API_KEY)"
[ -n "$REVALIDATE" ] && [ -n "$PREVIEW" ] || die "web.env thiếu WORDPRESS_REVALIDATE_SECRET hoặc WORDPRESS_PREVIEW_SECRET."
RESTART_WEB=0
if [ -z "$API_KEY" ]; then
  API_KEY="$(random_hex)"
  printf '\nWORDPRESS_API_KEY=%s\n' "$API_KEY" >>"$WEB_ENV"
  RESTART_WEB=1
  echo "Đã thêm WORDPRESS_API_KEY vào web.env."
fi

step "Chuẩn bị thư mục và plugin"
mkdir -p "$HTML/wp-content/mu-plugins" "$HTML/wp-content/plugins" "$HTML/wp-content/database" "$HTML/wp-content/uploads" "$WP_DIR/dl"
chmod 750 "$WP_DIR"
docker pull -q "$IMAGE" >/dev/null
docker pull -q "$CLI_IMAGE" >/dev/null
for plugin in sqlite-database-integration seo-by-rank-math; do
  if [ ! -d "$HTML/wp-content/plugins/$plugin" ]; then
    curl -fsSL -o "$WP_DIR/dl/$plugin.zip" "https://downloads.wordpress.org/plugin/$plugin.latest-stable.zip"
    docker run --rm --user "$(id -u):$(id -g)" -v "$WP_DIR:/w" "$IMAGE" php -r \
      '$z = new ZipArchive; if ($z->open($argv[1]) !== true) exit(1); $z->extractTo("/w/html/wp-content/plugins/"); $z->close();' \
      -- "/w/dl/$plugin.zip"
  fi
done

if ! docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  # Quyền ghi tạm cho tài khoản đang chạy; cuối bước giao lại cho www-data (33) của container
  SQLITE="$HTML/wp-content/plugins/sqlite-database-integration"
  sed -e "s#{SQLITE_IMPLEMENTATION_FOLDER_PATH}#/var/www/html/wp-content/plugins/sqlite-database-integration#g" \
    -e "s#{SQLITE_PLUGIN}#sqlite-database-integration/load.php#g" "$SQLITE/db.copy" >"$HTML/wp-content/db.php"
  cp -r "$REPO_DIR/wordpress/mu-plugins/." "$HTML/wp-content/mu-plugins/"
  cat >"$HTML/nextjs-config.php" <<PHP
<?php
define( 'NEXTJS_URL', 'https://$DOMAIN' );
define( 'NEXTJS_REVALIDATE_SECRET', '$(php_string "$REVALIDATE")' );
define( 'NEXTJS_PREVIEW_SECRET', '$(php_string "$PREVIEW")' );
define( 'NEXTJS_API_KEY', '$(php_string "$API_KEY")' );
PHP
  cat >"$HTML/.htaccess" <<'HTACCESS'
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
RewriteBase /
RewriteRule ^index\.php$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.php [L]
</IfModule>
HTACCESS
fi

CONFIG_EXTRA="define('WP_HOME','https://$DOMAIN'); define('WP_SITEURL','https://$DOMAIN');
define('DB_DIR','/var/www/html/wp-content/database/'); define('DB_FILE','.ht.sqlite'); define('DISALLOW_FILE_EDIT', true);
require '/var/www/html/nextjs-config.php';"

step "Chạy WordPress"
if ! docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker run -d --name "$CONTAINER" --restart unless-stopped --memory 512m \
    -p "127.0.0.1:$WP_PORT:80" -e "WORDPRESS_CONFIG_EXTRA=$CONFIG_EXTRA" \
    -v "$HTML:/var/www/html" "$IMAGE" >/dev/null
else
  docker start "$CONTAINER" >/dev/null
fi
for _ in $(seq 1 60); do
  [ -f "$HTML/wp-config.php" ] && [ -f "$HTML/wp-includes/version.php" ] && break
  sleep 2
done
[ -f "$HTML/wp-config.php" ] || die "WordPress chưa khởi động. Xem: docker logs $CONTAINER"
docker exec "$CONTAINER" chown -R 33:33 /var/www/html

wp() {
  docker run --rm -i --user 33:33 --volumes-from "$CONTAINER" --network "container:$CONTAINER" \
    -e "WORDPRESS_CONFIG_EXTRA=$CONFIG_EXTRA" -e HOME=/tmp "$CLI_IMAGE" wp "$@"
}

if ! wp core is-installed >/dev/null 2>&1; then
  step "Tạo tài khoản quản trị WordPress (mật khẩu bạn tự đặt, không hiện khi gõ)"
  read -rp "Tên đăng nhập: " ADMIN_USER
  read -rp "Email: " ADMIN_EMAIL
  read -rsp "Mật khẩu (ít nhất 12 ký tự): " ADMIN_PASS
  echo
  [ "${#ADMIN_PASS}" -ge 12 ] || die "Mật khẩu quá ngắn. Chạy lại script."
  printf '%s\n' "$ADMIN_PASS" | wp core install --url="https://$DOMAIN" --title="datgio.vn" \
    --admin_user="$ADMIN_USER" --admin_email="$ADMIN_EMAIL" --skip-email --prompt=admin_password >/dev/null
  unset ADMIN_PASS
fi

step "Cài đặt tiếng Việt, đường dẫn bài viết, Rank Math"
wp language core install vi --activate >/dev/null 2>&1 || echo "Chưa tải được gói tiếng Việt, đổi sau trong Cài đặt."
wp plugin activate seo-by-rank-math >/dev/null
wp rewrite structure '/blog/%postname%/' --category-base='blog/category' --tag-base='blog/tag' >/dev/null

step "Cấu hình Nginx (cần mật khẩu sudo)"
SNIPPET=/etc/nginx/snippets/datgio-wordpress.conf
sudo mkdir -p /etc/nginx/snippets
sudo tee "$SNIPPET" >/dev/null <<NGINX
# WordPress (bài viết, SEO) — do scripts/setup-wordpress.sh tạo
location = /xmlrpc.php { deny all; }
location = /wp-login.php {
    limit_req zone=datgio_auth burst=10 nodelay;
    proxy_pass http://127.0.0.1:$WP_PORT;
}
location = /wp-cron.php { proxy_pass http://127.0.0.1:$WP_PORT; }
location = /wp-admin { return 301 /wp-admin/; }
location ^~ /wp-admin/ {
    client_max_body_size 32m;
    proxy_read_timeout 120s;
    proxy_pass http://127.0.0.1:$WP_PORT;
}
location ^~ /wp-json/ {
    client_max_body_size 32m;
    proxy_pass http://127.0.0.1:$WP_PORT;
}
location ^~ /wp-includes/ { proxy_pass http://127.0.0.1:$WP_PORT; }
location ^~ /wp-content/ { proxy_pass http://127.0.0.1:$WP_PORT; }
NGINX

if ! grep -q "datgio-wordpress.conf" "$SITE_FILE"; then
  TARGET="$(readlink -f "$SITE_FILE")"
  # Bản sao lưu để ngoài sites-enabled, nếu không Nginx nạp cả hai
  cp "$TARGET" "$WP_DIR/nginx-$DOMAIN.bak"
  sudo sed -i '0,/^\s*location \/ {/s##    include snippets/datgio-wordpress.conf;\n\n&#' "$TARGET"
  grep -q "datgio-wordpress.conf" "$TARGET" || die "Không chèn được vào $TARGET (không thấy 'location / {')."
  if ! sudo /usr/sbin/nginx -t; then
    sudo cp "$WP_DIR/nginx-$DOMAIN.bak" "$TARGET"
    die "Cấu hình Nginx lỗi, đã khôi phục bản cũ."
  fi
else
  sudo /usr/sbin/nginx -t
fi
sudo systemctl reload nginx

if [ "$RESTART_WEB" = 1 ]; then
  step "Khởi động lại website để nhận khoá mới"
  pm2 restart "$WEB_PROCESS" >/dev/null
fi

step "Xong. Đăng nhập tại https://$DOMAIN/wp-admin/"
