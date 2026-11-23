#!/usr/bin/env bash
# Triển khai gói build sẵn lên VPS (chạy TRÊN VPS). Gói do workflow "Deploy" dựng và gửi lên.
#
# Cách dùng:  scripts/deploy-bundle.sh /đường/dẫn/365home-bundle.tgz
#
# Biến môi trường tuỳ chọn:
#   APP_DIR        thư mục triển khai (mặc định ~/apps/365home-test), tách khỏi thư mục clone mã nguồn
#   KEEP_RELEASES  số bản cũ giữ lại để quay lui (mặc định 3)
#   NODE_BIN       Node dùng cho PM2 (vd /home/dev/.nvm/versions/node/v24.x/bin/node)
#   SKIP_PM2=1     chỉ giải nén và cài gói, không động tới PM2
set -euo pipefail

BUNDLE="${1:?Cách dùng: deploy-bundle.sh <gói .tgz>}"
APP_DIR="${APP_DIR:-$HOME/apps/365home-test}"
# Variable GitHub thường ghi ~/apps/...; dấu ~ nằm trong nháy thì shell không tự mở rộng
APP_DIR="${APP_DIR/#\~/$HOME}"
KEEP_RELEASES="${KEEP_RELEASES:-3}"
NODE="${NODE_BIN:-node}"

[ -f "$BUNDLE" ] || { echo "Không thấy gói: $BUNDLE" >&2; exit 1; }

# Backend cần Node >= 22 (nestjs-pino, file-type...). VPS cũ thường là Node 20.
major="$("$NODE" -p 'process.versions.node.split(".")[0]')"
if [ "$major" -lt 22 ]; then
  echo "Node hiện tại là v$("$NODE" -v | tr -d v), cần >= 22 (khuyên Node 24). Đặt NODE_BIN hoặc dùng nvm." >&2
  exit 1
fi

for env_file in web.env backend.env; do
  [ -f "$APP_DIR/shared/$env_file" ] || {
    echo "Thiếu $APP_DIR/shared/$env_file (xem README, mục \"Triển khai lên VPS\")." >&2
    exit 1
  }
done

mkdir -p "$APP_DIR/releases"
tmp="$(mktemp -d "$APP_DIR/releases/.unpack.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

echo "→ Giải nén gói"
tar -xzf "$BUNDLE" -C "$tmp"
version="$(tr -d '[:space:]' < "$tmp/VERSION")"
[ -n "$version" ] || { echo "Gói thiếu file VERSION" >&2; exit 1; }
release="$APP_DIR/releases/$version"

if [ -d "$release" ]; then
  echo "→ Bản $version đã có, dùng lại"
  touch "$release" # đánh dấu mới nhất để không bị dọn nhầm
else
  mv "$tmp" "$release"
  trap - EXIT
fi

echo "→ Cài gói production của backend (không chạy postinstall: Prisma Client đã nằm sẵn trong dist)"
(cd "$release/backend" && PATH="$(dirname "$(command -v "$NODE")"):$PATH" npm ci --omit=dev --ignore-scripts --no-audit --no-fund)

# File .env của backend đọc từ thư mục chạy; bản chạy luôn dùng cấu hình trong shared/
ln -sfn "$APP_DIR/shared/backend.env" "$release/backend/.env"

echo "→ Chuyển 'current' sang bản $version"
ln -sfn "$release" "$APP_DIR/current.new"
mv -T "$APP_DIR/current.new" "$APP_DIR/current"

if [ "${SKIP_PM2:-0}" != "1" ]; then
  echo "→ Khởi động lại PM2"
  export APP_DIR NODE_BIN APP_NAME WEB_PORT
  config="$(cd "$(dirname "$0")/.." && pwd)/deploy/ecosystem.config.cjs"
  pm2 startOrRestart "$config" --update-env
  pm2 save
fi

echo "→ Dọn các bản cũ (giữ $KEEP_RELEASES bản mới nhất)"
(cd "$APP_DIR/releases" && ls -1dt */ 2>/dev/null | tail -n +"$((KEEP_RELEASES + 1))" | xargs -r rm -rf --)

echo "Xong: $version"
