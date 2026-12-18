/**
 * Duyệt thử toàn bộ các trang của website như người dùng thật (khách, tài khoản khách, đối tác, admin) trên một bản web
 * ĐANG CHẠY (nên là bản production: lỗi hiện thành trang 500 thay vì lớp phủ lỗi của chế độ dev) và báo mọi trang lỗi:
 * mã trạng thái khác 200, trang đăng nhập khi đã đăng nhập, hoặc chữ lỗi / "NaN" / "undefined" / "[object Object]" hiện
 * trên giao diện. Chạy: `npm run e2e:site` (backend và web phải đang chạy; đặt `WEB_URL`, mặc định http://127.0.0.1:3100).
 *
 * AN TOÀN: chỉ chạy khi DATABASE_URL trỏ vào máy này. Tự tạo admin, đối tác (gắn vào đối tác có nhiều sân nhất) và khách
 * tạm, đăng nhập qua NextAuth rồi xoá hết ở cuối kể cả khi lỗi. Chỉ đọc (GET), không bấm nút nào.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { hash } from "@node-rs/argon2";
import { API, call, cleanup, connectDb, registerCustomer } from "./lib.mjs";

const WEB = (process.env.WEB_URL ?? "http://127.0.0.1:3100").replace(/\/$/, "");
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const APP = join(ROOT, "src", "app");
const db = await connectDb();
const stamp = Date.now().toString().slice(-6);

/* ---------- Danh sách trang từ thư mục src/app ---------- */
const legacy = [
  ...readFileSync(join(ROOT, "src", "constants", "legacy-paths.ts"), "utf8").matchAll(
    /url: "([^"]+)", folder: "([^"]+)"/g,
  ),
].map((match) => ({ url: match[1], folder: match[2] }));

function pages(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...pages(path));
    else if (name === "page.tsx") found.push(relative(APP, dir));
  }
  return found;
}

/** `(client)\san\[slug]` → `/san/[slug]/`: bỏ nhóm route, đổi thư mục tiếng Anh về URL công khai đã có (như next.config.ts) */
function publicPath(folder) {
  const parts = folder.split(sep).filter((part) => !/^\(.*\)$/.test(part));
  let path = `/${parts.join("/")}`;
  for (const item of legacy) {
    if (path === item.folder || path.startsWith(`${item.folder}/`)) {
      path = item.url + path.slice(item.folder.length);
      break;
    }
  }
  return path === "/" ? "/" : `${path}/`;
}

const templates = pages(APP)
  .map(publicPath)
  .filter((path) => !path.startsWith("/admin/(print)"))
  .sort();

/* ---------- Tài khoản tạm và đăng nhập NextAuth ---------- */
const created = { users: [], phones: [] };
const password = randomBytes(9).toString("hex");

async function tempStaff(kind) {
  const id = randomUUID();
  const email = `e2e-site-${kind}-${stamp}@datgio.test`;
  let partnerId = null;
  if (kind === "partner") {
    const row = await db.query(
      `select partner_id, count(*) n from courts where partner_id is not null and deleted_at is null
        group by partner_id order by n desc limit 1`,
    );
    partnerId = row.rows[0]?.partner_id ?? null;
  }
  await db.query(
    "insert into users(id,full_name,email,password,partner_id,created_at,updated_at) values($1,$2,$3,$4,$5,now(),now())",
    [id, `E2E ${kind}`, email, await hash(password), partnerId],
  );
  if (kind === "admin") {
    const role = await db.query("select id from roles where name='super-admin' limit 1");
    await db.query(
      "insert into model_has_roles(role_id,model_type,model_id) values($1,'App\\Models\\User',$2)",
      [role.rows[0].id, id],
    );
  }
  created.users.push(id);
  return { id, email };
}

/** Đăng nhập qua NextAuth (như trình duyệt) và trả về chuỗi cookie phiên */
async function signIn(fields) {
  const csrf = await fetch(`${WEB}/api/auth/csrf/`);
  const { csrfToken } = await csrf.json();
  const jar = new Map();
  const keep = (response) => {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
  };
  keep(csrf);
  const header = () => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const response = await fetch(`${WEB}/api/auth/callback/backend/?json=true`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: header() },
    body: new URLSearchParams({ csrfToken, callbackUrl: `${WEB}/`, json: "true", ...fields }),
  });
  keep(response);
  const hasSession = [...jar.keys()].some((name) => name.includes("session-token"));
  if (!hasSession)
    throw new Error(`Đăng nhập NextAuth thất bại (${response.status}) cho ${fields.flow}`);
  return header();
}

/* ---------- Dữ liệu mẫu cho trang có tham số ---------- */
async function firstRow(sql) {
  try {
    return (await db.query(sql)).rows[0] ?? null;
  } catch {
    return null;
  }
}

/** Mã mẫu của một thư mục admin dạng `/admin/<tài nguyên>/[id]/`: thử các API danh sách theo tên thư mục */
async function adminSample(resource, token) {
  for (const path of [`/admin/${resource}?limit=5`, `/admin/${resource}`, `/${resource}`]) {
    const result = await call("GET", path, token).catch(() => null);
    if (result?.status !== 200) continue;
    const list = Array.isArray(result.json) ? result.json : (result.json?.items ?? []);
    const id = list[0]?.id;
    if (id !== undefined && id !== null) return String(id);
  }
  return null;
}

async function sampleFor(template, token) {
  const set = (value) => (value === undefined || value === null ? null : String(value));
  if (template.startsWith("/san/"))
    return set(
      (
        await firstRow(
          "select slug from courts where deleted_at is null and is_active order by id limit 1",
        )
      )?.slug,
    );
  if (template.startsWith("/khu-vuc/")) return "ho-chi-minh";
  if (template.startsWith("/thong-tin-dat-phong/"))
    return set((await firstRow("select code from court_bookings order by id desc limit 1"))?.code);
  if (template.startsWith("/forms/"))
    return set((await firstRow("select id from forms order by id limit 1"))?.id);
  if (template.startsWith("/pages/"))
    return set((await firstRow("select slug from pages order by id limit 1"))?.slug);
  if (template.startsWith("/funds/"))
    return set((await firstRow("select code from court_booking_funds order by id limit 1"))?.code);
  if (template.startsWith("/admin/customers/"))
    return set(
      (
        await firstRow(
          "select id from customers where deleted_at is null order by created_at limit 1",
        )
      )?.id,
    );
  if (template.startsWith("/partner/courts/")) return null;
  const match = /^\/admin\/([a-z-]+)\/\[id\]\/$/.exec(template);
  if (match) return adminSample(match[1], token);
  return null;
}

/* ---------- Duyệt và kiểm tra ---------- */
const BAD_TEXT = [
  /\bNaN\b/,
  /\bundefined\b/,
  /\[object Object\]/,
  /Application error/i,
  /BackendError/,
  /Internal Server Error/i,
  /This page couldn.t load/i,
  /Unhandled Runtime Error/i,
];

const visibleText = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ");

const problems = [];
const skipped = [];
const visited = new Set();
const discovered = new Map();
let checked = 0;

/** Tính năng đang tắt theo quyết định của chủ dự án (Tìm bạn chơi): 404 là đúng, không tính lỗi */
const OFF_FEATURES = ["/open-matches/"];

/** Gom liên kết nội bộ trong trang để duyệt tiếp (bài viết, trang chi tiết admin, đơn...) */
function collectLinks(html, cookie) {
  for (const match of html.matchAll(/href="(\/[^"#?]*)"/g)) {
    const path = match[1].replace(/&amp;/g, "&");
    if (path.startsWith("/_next") || path.startsWith("/api/") || /\.[a-z0-9]{2,5}$/i.test(path))
      continue;
    if (/(logout|dang-xuat|signout)/i.test(path)) continue;
    const url = path.endsWith("/") ? path : `${path}/`;
    if (!visited.has(url) && !discovered.has(url)) discovered.set(url, cookie);
  }
}

async function visit(url, cookie, { allow = [200] } = {}) {
  if (visited.has(url)) return;
  visited.add(url);
  if (OFF_FEATURES.some((prefix) => url.startsWith(prefix))) allow = [404];
  checked++;
  const started = Date.now();
  let response;
  try {
    response = await fetch(`${WEB}${url}`, {
      redirect: "manual",
      headers: cookie ? { Cookie: cookie } : {},
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    problems.push(`${url} → không tải được: ${error.message}`);
    return;
  }
  const html = await response.text();
  const ms = Date.now() - started;
  if (!allow.includes(response.status)) {
    const where = response.headers.get("location");
    problems.push(`${url} → HTTP ${response.status}${where ? ` → ${where}` : ""} (${ms}ms)`);
    return;
  }
  collectLinks(html, cookie);
  const text = visibleText(html);
  for (const pattern of BAD_TEXT) {
    const hit = pattern.exec(text);
    if (hit) {
      problems.push(`${url} → có chữ "${text.slice(Math.max(0, hit.index - 40), hit.index + 60)}"`);
      break;
    }
  }
  if (ms > 20_000) problems.push(`${url} → chậm ${ms}ms`);
}

async function pool(items, limit, work) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (queue.length) await work(queue.shift());
    }),
  );
}

try {
  const health = await fetch(`${WEB}/`).catch(() => null);
  if (!health)
    throw new Error(
      `Web không phản hồi tại ${WEB}. Chạy bản production trước (xem README, mục kiểm thử).`,
    );

  const adminAccount = await tempStaff("admin");
  const partnerAccount = await tempStaff("partner");
  const phone = `09190${stamp.slice(-5)}`;
  created.phones.push(phone);
  const customer = await registerCustomer(phone, "E2E Khach Duyet Trang");
  if (!customer.token) throw new Error(`Không tạo được khách tạm: ${customer.error}`);

  const adminCookie = await signIn({
    flow: "staff",
    kind: "admin",
    login: adminAccount.email,
    password,
  });
  const partnerCookie = await signIn({
    flow: "staff",
    kind: "partner",
    login: partnerAccount.email,
    password,
  });
  const customerCookie = await signIn({ flow: "otp", phone, code: "123456" });
  const adminToken = (
    await call("POST", "/auth/staff/login", null, { login: adminAccount.email, password })
  ).json?.accessToken;

  const jobs = [];
  for (const template of templates) {
    let url = template;
    if (template.includes("[")) {
      const value = await sampleFor(template, adminToken);
      if (value === null) {
        skipped.push(`${template} (không có dữ liệu mẫu hoặc cần dữ liệu riêng)`);
        continue;
      }
      url = template.replace(/\[[^\]]+\]/, encodeURIComponent(value));
      if (url.includes("[")) {
        skipped.push(`${template} (nhiều tham số)`);
        continue;
      }
    }
    // Trang đăng nhập khi đã đăng nhập sẽ chuyển hướng: duyệt riêng bằng cookie rỗng
    const isLogin = /\/(login|dang-nhap|partner-login)\/$/.test(url);
    const area = url.startsWith("/admin/")
      ? "admin"
      : url.startsWith("/partner/")
        ? "partner"
        : "client";
    const cookie = isLogin
      ? null
      : area === "admin"
        ? adminCookie
        : area === "partner"
          ? partnerCookie
          : url.startsWith("/tai-khoan/")
            ? customerCookie
            : null;
    jobs.push({ url, cookie });
  }

  console.log(
    `Duyệt ${jobs.length} trang trên ${WEB} (bỏ qua ${skipped.length} trang cần dữ liệu riêng)`,
  );
  // Trang chủ yếu có tham số tuỳ chọn mà thư mục không liệt kê được
  for (const url of ["/s/", "/s/ho-chi-minh/", "/s/?type=pickleball", "/s/?q=san"])
    jobs.push({ url, cookie: null });
  await pool(jobs, 4, ({ url, cookie }) => visit(url, cookie));

  // Duyệt bằng trình duyệt thật (BROWSER=mobile hoặc desktop): đo tràn ngang, lỗi console và lỗi script của từng trang
  if (process.env.BROWSER) {
    const { chromium } = await import("playwright-core");
    const mobile = process.env.BROWSER === "mobile";
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
      headless: true,
    });
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const urlOf = (path) => new URL(path, WEB).href;
    const cookiesOf = (header) =>
      header
        ? header.split("; ").map((pair) => {
            const at = pair.indexOf("=");
            return { name: pair.slice(0, at), value: pair.slice(at + 1), url: WEB };
          })
        : [];
    let done = 0;
    const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
    for (const { url, cookie } of jobs) {
      if (OFF_FEATURES.some((prefix) => url.startsWith(prefix))) continue;
      if (only && !only.test(url)) continue;
      await context.clearCookies();
      await context.addCookies(cookiesOf(cookie));
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(`script: ${error.message.slice(0, 120)}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text().slice(0, 120)}`);
      });
      try {
        // Trang có luồng sự kiện (SSE) không bao giờ "yên mạng": chờ tải xong rồi đợi hydrate thay vì networkidle
        await page.goto(urlOf(url), { waitUntil: "load", timeout: 30_000 });
        await page.waitForTimeout(2500);
      } catch (error) {
        errors.push(`tải: ${error.message.slice(0, 100)}`);
      }
      const width = mobile ? 390 : 1440;
      const overflow = await page
        .evaluate(
          ([limit, limitBad]) => {
            const doc = document.documentElement;
            if (doc.scrollWidth <= limit + 1) return null;
            const clipped = (el) => {
              for (let p = el.parentElement; p && p !== doc; p = p.parentElement) {
                const o = getComputedStyle(p).overflowX;
                if (["auto", "scroll", "hidden", "clip"].includes(o)) return true;
              }
              return false;
            };
            const bad = [];
            for (const el of document.querySelectorAll("body *")) {
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.right > limit + 2 && !clipped(el)) {
                bad.push(
                  `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")} phải=${Math.round(r.right)}`,
                );
                if (bad.length >= Number(limitBad)) break;
              }
            }
            return { scrollWidth: doc.scrollWidth, bad };
          },
          [width, process.env.OFFENDERS ?? 3],
        )
        .catch(() => null);
      if (overflow) {
        problems.push(
          `${url} [${process.env.BROWSER}] tràn ngang: rộng ${overflow.scrollWidth}px > ${width}px (${overflow.bad.join("; ")})`,
        );
      }
      // Bỏ qua tiếng ồn không phải lỗi của trang: tài nguyên bên thứ ba, bản đồ nền
      for (const error of errors.filter(
        (line) => !/tile|favicon|net::ERR_(BLOCKED|ABORTED)/i.test(line),
      )) {
        problems.push(`${url} [${process.env.BROWSER}] ${error}`);
      }
      await page.close();
      if (++done % 25 === 0) console.log(`  ... ${done}/${jobs.length}`);
    }
    await browser.close();
  }

  // Đường xuất tệp và API của khu admin: trả 200 (tệp) hoặc 4xx có chủ ý khi thiếu tham số, không bao giờ 5xx
  for (const url of [
    "/api/admin/court-bookings/export/",
    "/api/admin/warehouse-items/export/",
    "/api/admin/warehouse-rentals/export/",
    "/api/admin/warehouse-stock-checks/export/",
    "/api/admin/warehouse-stock-ins/export/",
    "/api/admin/warehouse-stock-outs/export/",
    "/api/admin/locations/provinces/",
    "/api/admin/media/",
    "/api/admin/media/folders/",
    "/api/locations/provinces/",
    "/api/courts/search/?q=san",
  ]) {
    const response = await fetch(`${WEB}${url}`, {
      headers: { Cookie: adminCookie },
      redirect: "manual",
    });
    await response.arrayBuffer();
    if (response.status >= 500) problems.push(`${url} → HTTP ${response.status}`);
  }

  // Lượt hai: theo các liên kết tìm thấy (tối đa MAX_LINKS) để phủ cả trang chi tiết và bài viết
  const MAX_LINKS = Number(process.env.MAX_LINKS ?? 400);
  const second = [...discovered].slice(0, MAX_LINKS).map(([url, cookie]) => ({ url, cookie }));
  console.log(`Theo ${second.length}/${discovered.size} liên kết tìm thấy...`);
  await pool(second, 4, ({ url, cookie }) => visit(url, cookie));

  // Một số trang chủ ý trả 404 khi tính năng tắt (kèo): kiểm tra riêng để không tính là lỗi
  console.log(`\nĐã kiểm tra ${checked} trang.`);
  if (skipped.length) {
    console.log("\nBỏ qua:");
    for (const line of skipped) console.log(`  - ${line}`);
  }
  if (problems.length) {
    console.log(`\n${problems.length} VẤN ĐỀ:`);
    for (const line of problems) console.log(`  FAIL ${line}`);
  } else {
    console.log("\nKhông có trang nào lỗi.");
  }
} catch (error) {
  problems.push(`Dừng giữa chừng: ${error.message}`);
  console.log(`\nLỖI: ${error.message}`);
} finally {
  for (const id of created.users) {
    await db.query("delete from model_has_roles where model_id = $1", [id]).catch(() => {});
    await db.query("delete from users where id = $1", [id]).catch(() => {});
  }
  await cleanup(db, { phones: created.phones, adminIds: [] }).catch(() => {});
  await db.end();
}
process.exit(problems.length ? 1 : 0);
