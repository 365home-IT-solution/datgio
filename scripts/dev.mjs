/**
 * `npm run dev`: bật WordPress chạy trên máy (php -S, xem docs/wordpress-local.md) nếu cần, chờ nó sẵn
 * sàng rồi chạy `next dev`. Tắt Next.js (Ctrl+C) thì tắt WordPress theo.
 *
 * Chỉ bật WordPress khi:
 * - `WORDPRESS_URL` (biến môi trường hoặc .env*.local / .env*) trỏ vào localhost / 127.0.0.1;
 * - đã dựng `wordpress/local/site` (có wp-load.php);
 * - cổng đó chưa có WordPress chạy sẵn.
 * Còn lại chỉ chạy `next dev` như bình thường. Chỉ chạy Next.js: `npm run dev:next`.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { parseEnv } from "node:util";

const root = process.cwd();
const wpDir = join(root, "wordpress", "local");
const log = (message) => console.log(`\x1b[36m[wordpress]\x1b[0m ${message}`);

/** WORDPRESS_URL theo thứ tự ưu tiên của Next.js khi dev, không ghi vào process.env của Next */
function wordpressUrl() {
  if (process.env.WORDPRESS_URL !== undefined) return process.env.WORDPRESS_URL;
  for (const file of [".env.development.local", ".env.local", ".env.development", ".env"]) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    const value = parseEnv(readFileSync(path, "utf8")).WORDPRESS_URL;
    if (value !== undefined) return value;
  }
  return "";
}

/**
 * WordPress trả lời (kể cả 401 do khoá REST API) là đã chạy. Lần đầu khởi động có thể mất vài giây; php -S
 * xử lý một request mỗi lúc nên đợi lâu một lần thay vì huỷ sớm rồi gửi dồn request.
 */
async function isUp(url, timeout = 10_000) {
  try {
    const res = await fetch(new URL("/wp-json/", url), { signal: AbortSignal.timeout(timeout) });
    return res.status < 500;
  } catch {
    return false;
  }
}

/** Bật `php -S` cho WordPress local; trả tiến trình con hoặc null nếu không cần / không bật được */
async function startWordPress() {
  const raw = wordpressUrl().trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) return null;
  if (!existsSync(join(wpDir, "site", "wp-load.php"))) {
    log(
      `${raw} chưa dựng (thiếu wordpress/local/site). Xem docs/wordpress-local.md, hoặc để trống WORDPRESS_URL.`,
    );
    return null;
  }
  if (await isUp(url, 1500)) {
    log(`đang chạy sẵn ở ${url.origin}`);
    return null;
  }

  const port = url.port || "80";
  // php -S ghi mọi request ra stderr: chỉ hiện dòng lỗi để không làm rối log của Next.js
  const php = spawn("php", ["-S", `${url.hostname}:${port}`, "-t", "site", "router.php"], {
    cwd: wpDir,
    stdio: ["ignore", "ignore", "pipe"],
  });
  php.stderr.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (/fatal|error|failed|warning/i.test(line) && !/ \[(200|30\d|404)\]: /.test(line)) {
        console.error(`\x1b[33m[wordpress]\x1b[0m ${line}`);
      }
    }
  });
  const failed = new Promise((resolve) => {
    php.once("error", (error) =>
      resolve(`không chạy được php (${error.message}). Cài PHP ≥ 8.1 hoặc để trống WORDPRESS_URL.`),
    );
    php.once("exit", (code) =>
      resolve(`php dừng ngay khi khởi động (mã ${code}). Cổng ${port} có thể đang bận.`),
    );
  });

  const started = Date.now();
  while (Date.now() - started < 60_000) {
    const problem = await Promise.race([
      failed,
      new Promise((r) => setTimeout(() => r(null), 300)),
    ]);
    if (problem) {
      log(problem);
      return null;
    }
    if (await isUp(url)) {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      log(`đã bật ở ${url.origin} sau ${seconds} giây (tắt cùng dev server)`);
      return php;
    }
  }
  log(
    `chưa phản hồi sau 60 giây ở ${url.origin}; vẫn chạy Next.js, trang có thể báo lỗi WordPress.`,
  );
  return php;
}

const wordpress = await startWordPress();

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const next = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
});

function stopWordPress() {
  if (wordpress && wordpress.exitCode === null) wordpress.kill();
}

next.on("exit", (code, signal) => {
  stopWordPress();
  process.exit(code ?? (signal ? 1 : 0));
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    next.kill(signal);
    stopWordPress();
  });
}
process.on("exit", stopWordPress);
