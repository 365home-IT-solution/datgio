#!/usr/bin/env bash
# Cài sao lưu database hằng ngày lúc 03:00 trên VPS và chạy thử một lần. Chạy MỘT LẦN bằng tài khoản deploy:
#
#   bash scripts/setup-backup.sh
#
# - Chép backup-db.sh sang ~/apps/datgio-backup/ (không phụ thuộc thư mục release, vốn bị thay mỗi lần deploy).
# - Thêm một dòng vào crontab của tài khoản này; log ở BACKUP_DIR/backup.log.
# Chạy lại an toàn: thay dòng cũ bằng dòng mới, không nhân đôi.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/datgio-test}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/datgio}"
KEEP="${KEEP:-14}"
BIN_DIR="${BIN_DIR:-$HOME/apps/datgio-backup}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MARK="# datgio-db-backup"

die() { printf 'LỖI: %s\n' "$1" >&2; exit 1; }

command -v crontab >/dev/null || die "Chưa có crontab (cài gói cron)."
[ -f "$SCRIPT_DIR/backup-db.sh" ] || die "Không thấy backup-db.sh cạnh script."

mkdir -p "$BIN_DIR" "$BACKUP_DIR"
install -m 700 "$SCRIPT_DIR/backup-db.sh" "$BIN_DIR/backup-db.sh"

LINE="0 3 * * * BACKEND_ENV=\"$APP_DIR/shared/backend.env\" BACKUP_DIR=\"$BACKUP_DIR\" KEEP=$KEEP bash \"$BIN_DIR/backup-db.sh\" >>\"$BACKUP_DIR/backup.log\" 2>&1 $MARK"
# Đọc hết crontab hiện tại vào biến rồi mới ghi lại, để không mất các dòng cron khác
CURRENT="$(crontab -l 2>/dev/null | grep -vF "$MARK" || true)"
if [ -n "$CURRENT" ]; then printf '%s\n%s\n' "$CURRENT" "$LINE"; else printf '%s\n' "$LINE"; fi | crontab -
echo "Đã cài lịch sao lưu 03:00 hằng ngày."

echo "Chạy thử một lần..."
BACKEND_ENV="$APP_DIR/shared/backend.env" BACKUP_DIR="$BACKUP_DIR" KEEP="$KEEP" bash "$BIN_DIR/backup-db.sh"
echo "Xong. Xem log: $BACKUP_DIR/backup.log"
