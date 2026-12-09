#!/usr/bin/env bash
# Sao lưu database PostgreSQL của backend: một file nén mỗi lần, giữ KEEP bản mới nhất.
#
#   bash scripts/backup-db.sh
#
# Biến môi trường (đều có giá trị mặc định):
#   BACKEND_ENV  file backend.env có DATABASE_URL     (mặc định ~/apps/datgio-test/shared/backend.env)
#   BACKUP_DIR   thư mục chứa bản sao lưu             (mặc định ~/backups/datgio)
#   KEEP         số bản giữ lại                        (mặc định 14)
# Mật khẩu database đọc từ backend.env, đưa cho pg_dump bằng biến môi trường (không lộ trong danh sách tiến trình)
# và không in ra màn hình. File sao lưu chỉ chủ tài khoản đọc được (quyền 600).
set -euo pipefail

BACKEND_ENV="${BACKEND_ENV:-$HOME/apps/datgio-test/shared/backend.env}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/datgio}"
KEEP="${KEEP:-14}"

die() { printf 'LỖI: %s\n' "$1" >&2; exit 1; }

command -v pg_dump >/dev/null || die "Chưa có pg_dump (cài gói postgresql-client cùng phiên bản với máy chủ database)."
command -v node >/dev/null || die "Chưa có node."
[ -f "$BACKEND_ENV" ] || die "Không thấy $BACKEND_ENV."
case "$KEEP" in '' | *[!0-9]*) die "KEEP phải là số nguyên dương." ;; esac
[ "$KEEP" -ge 1 ] || die "KEEP phải từ 1 trở lên."

# Tách DATABASE_URL (và DATABASE_SCHEMA) thành các biến PG*, mỗi biến bọc trong nháy đơn
PG_VARS="$(
  BACKEND_ENV="$BACKEND_ENV" node -e '
    const fs = require("node:fs");
    const env = {};
    for (const line of fs.readFileSync(process.env.BACKEND_ENV, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^(["\x27])(.*)\1$/, "$2");
    }
    if (!env.DATABASE_URL) { console.error("backend.env thiếu DATABASE_URL"); process.exit(1); }
    const url = new URL(env.DATABASE_URL);
    const q = (v) => "\x27" + String(v).replace(/\x27/g, "\x27\\\x27\x27") + "\x27";
    const out = {
      PGHOST: url.hostname,
      PGPORT: url.port || "5432",
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
      DB_SCHEMA: env.DATABASE_SCHEMA || url.searchParams.get("schema") || "",
    };
    for (const [k, v] of Object.entries(out)) console.log(`export ${k}=${q(v)}`);
  '
)" || die "Không đọc được DATABASE_URL trong $BACKEND_ENV."
eval "$PG_VARS"

umask 077
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/datgio-$STAMP.sql.gz"
TMP="$FILE.part"
trap 'rm -f "$TMP"' EXIT

ARGS=(--no-owner --no-privileges)
[ -n "${DB_SCHEMA:-}" ] && ARGS+=(--schema "$DB_SCHEMA")

pg_dump "${ARGS[@]}" | gzip -9 >"$TMP"
# pipefail đã bắt lỗi pg_dump; file rỗng cũng coi là lỗi
[ -s "$TMP" ] || die "File sao lưu rỗng."
chmod 600 "$TMP"
mv "$TMP" "$FILE"
trap - EXIT

# Giữ KEEP bản mới nhất, xoá các bản cũ hơn
mapfile -t OLD < <(ls -1t "$BACKUP_DIR"/datgio-*.sql.gz 2>/dev/null | tail -n +"$((KEEP + 1))")
if [ "${#OLD[@]}" -gt 0 ]; then rm -f -- "${OLD[@]}"; fi

printf '%s Đã sao lưu: %s (%s), giữ %s bản mới nhất.\n' "$(date '+%F %T')" "$FILE" "$(du -h "$FILE" | cut -f1)" "$KEEP"
