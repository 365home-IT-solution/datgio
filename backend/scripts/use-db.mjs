// Chuyển backend giữa database local và database server bằng một lệnh (chạy trong thư mục backend):
//
//   npm run db:use -- local        dùng database local
//   npm run db:use -- server       dùng database server (dữ liệu thật)
//   npm run db:use -- status       đang dùng cấu hình nào
//   npm run db:use -- save <tên>   lưu cấu hình hiện tại của .env thành `local` hoặc `server`
//
// Mỗi cấu hình là một file `.env.<tên>-db` (git bỏ qua) chỉ giữ 3 khoá: DATABASE_URL, DATABASE_SCHEMA và
// MEDIA_PUBLIC_URL. Khi chuyển chỉ thay đúng 3 khoá này trong `.env`, các khoá khác (khoá JWT, cổng...) giữ nguyên.
// Đặt DB_USE_DIR để chạy trên một thư mục khác (dùng khi thử script).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KEYS = ["DATABASE_URL", "DATABASE_SCHEMA", "MEDIA_PUBLIC_URL"];
const NAMES = ["local", "server"];

const root =
  process.env.DB_USE_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(root, ".env");
const profilePath = (name) => path.join(root, `.env.${name}-db`);

const TEMPLATES = {
  local: [
    "DATABASE_URL=postgres://postgres:<mật-khẩu>@127.0.0.1:5432/<tên-database>",
    "DATABASE_SCHEMA=public",
    "MEDIA_PUBLIC_URL=http://localhost:4000/media",
  ],
};

/** Đọc các dòng `KEY=giá trị` (bỏ dòng trống và chú thích) */
function parseKeys(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match) values.set(match[1], match[2]);
  }
  return values;
}

/** Thay (hoặc thêm) các khoá trong nội dung .env, giữ nguyên mọi dòng khác và kiểu xuống dòng */
function applyKeys(text, values) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let result = text;
  for (const [key, value] of values) {
    const line = new RegExp(`^${key}=.*$`, "m");
    result = line.test(result)
      ? result.replace(line, () => `${key}=${value}`)
      : `${result}${result === "" || result.endsWith("\n") ? "" : eol}${key}=${value}${eol}`;
  }
  return result;
}

/** Che mật khẩu trong chuỗi kết nối để in ra màn hình */
function describe(values) {
  const raw = values.get("DATABASE_URL");
  if (!raw) return "(chưa có DATABASE_URL)";
  try {
    const url = new URL(raw);
    return `${decodeURIComponent(url.username)}@${url.hostname}:${url.port || "5432"}${url.pathname}, schema ${values.get("DATABASE_SCHEMA") ?? "public"}, ảnh ${values.get("MEDIA_PUBLIC_URL") ?? "(mặc định)"}`;
  } catch {
    return "(DATABASE_URL không đọc được)";
  }
}

const same = (a, b) => KEYS.every((key) => (a.get(key) ?? "") === (b.get(key) ?? ""));

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

function readEnv() {
  return existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
}

function readProfile(name) {
  const file = profilePath(name);
  if (!existsSync(file)) return null;
  return parseKeys(readFileSync(file, "utf8"));
}

function status() {
  const current = parseKeys(readEnv());
  console.log(`.env hiện tại: ${describe(current)}`);
  const match = NAMES.filter((name) => {
    const profile = readProfile(name);
    return profile && same(profile, current);
  });
  console.log(
    match.length
      ? `Đang dùng cấu hình: ${match.join(", ")}`
      : "Không khớp cấu hình nào đã lưu (dùng `save local` hoặc `save server` để lưu).",
  );
  for (const name of NAMES) {
    console.log(`  ${name}: ${readProfile(name) ? "đã có" : "chưa có"} (.env.${name}-db)`);
  }
}

function use(name) {
  const profile = readProfile(name);
  if (!profile) {
    if (TEMPLATES[name]) {
      writeFileSync(profilePath(name), `${TEMPLATES[name].join("\n")}\n`);
      fail(
        `Chưa có .env.${name}-db. Đã tạo mẫu: mở file, điền mật khẩu và tên database rồi chạy lại.`,
      );
    }
    fail(
      `Chưa có .env.${name}-db. Kết nối được database ${name} rồi chạy \`npm run db:use -- save ${name}\` để lưu.`,
    );
  }
  const missing = KEYS.filter((key) => !profile.get(key));
  if (missing.length) fail(`.env.${name}-db thiếu: ${missing.join(", ")}`);
  if ([...profile.values()].some((value) => value.includes("<"))) {
    fail(`.env.${name}-db còn chỗ chưa điền (dấu < >). Sửa file rồi chạy lại.`);
  }

  writeFileSync(envPath, applyKeys(readEnv(), new Map(KEYS.map((key) => [key, profile.get(key)]))));
  console.log(`Đã chuyển sang ${name.toUpperCase()}: ${describe(profile)}`);
  if (name === "server") {
    console.log(
      "Lưu ý: đây là DỮ LIỆU THẬT. Không chạy db:migrate, db:baseline hay script nhập tay.",
    );
    console.log("Kết nối server cần tunnel SSH đang mở; cổng tunnel đổi thì sửa .env.server-db.");
  }
  console.log("Khởi động lại backend (Ctrl+C rồi npm run start:dev) để dùng cấu hình mới.");
}

function save(name) {
  if (!NAMES.includes(name)) fail("Tên cấu hình phải là `local` hoặc `server`.");
  const current = parseKeys(readEnv());
  if (!current.get("DATABASE_URL")) fail(".env chưa có DATABASE_URL để lưu.");
  const lines = KEYS.filter((key) => current.has(key)).map((key) => `${key}=${current.get(key)}`);
  writeFileSync(profilePath(name), `${lines.join("\n")}\n`);
  console.log(`Đã lưu .env.${name}-db: ${describe(current)}`);
}

const [command, argument] = process.argv.slice(2);
if (NAMES.includes(command)) use(command);
else if (command === "status") status();
else if (command === "save") save(argument);
else fail("Cách dùng: npm run db:use -- local | server | status | save <local|server>");
