/**
 * Phần dùng chung của các kịch bản kiểm thử đầu cuối (`extras-flow.mjs`, `concurrency-flow.mjs`): kết nối database có
 * kiểm tra "chỉ máy này", gọi API, tạo admin và khách tạm, tìm khung giờ trống, dọn dẹp.
 * (`booking-flow.mjs` có bản riêng của các hàm này, chưa chuyển sang đây.)
 */
import { Buffer } from "node:buffer";
import { randomBytes, randomUUID } from "node:crypto";
import "dotenv/config";
import { hash } from "@node-rs/argon2";
import pg from "pg";

export const API = process.env.API_URL ?? "http://127.0.0.1:4000";
export const COURT = Number(process.env.E2E_COURT ?? 4);

/** Kết nối database; từ chối nếu không phải máy này (các kịch bản tạo và xoá dữ liệu thật) */
export async function connectDb() {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://invalid");
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) {
    console.error(`Từ chối chạy: DATABASE_URL trỏ tới "${url.hostname}", không phải máy này.`);
    process.exit(2);
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  if (process.env.DATABASE_SCHEMA && process.env.DATABASE_SCHEMA !== "public") {
    await db.query(`set search_path to "${process.env.DATABASE_SCHEMA.replace(/"/g, "")}"`);
  }
  return db;
}

/** Bộ đếm kết quả: `check(tên, đúng, chi tiết)`, `section(tiêu đề)`, `summary()` trả mã thoát */
export function runner() {
  let pass = 0;
  const failures = [];
  return {
    check(name, ok, detail = "") {
      if (ok) {
        pass++;
        console.log(`  PASS ${name}`);
      } else {
        failures.push(name);
        console.log(`  FAIL ${name}${detail ? `\n       ${String(detail).slice(0, 300)}` : ""}`);
      }
    },
    fail(message) {
      failures.push(message);
    },
    section: (title) => console.log(`\n${title}`),
    summary() {
      console.log(`\nKết quả: ${pass} đạt, ${failures.length} lỗi`);
      failures.forEach((f) => console.log(`  - ${f}`));
      return failures.length ? 1 : 0;
    },
  };
}

export async function call(method, path, token, body, headers = {}) {
  const response = await globalThis.fetch(API + path, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: await response.json().catch(() => null) };
}

export const show = (r) => `HTTP ${r.status} ${JSON.stringify(r.json)}`;

export const vnDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

/** Đặt sân giới hạn theo IP (20 giây, 3 đơn chờ): lùi giờ tạo của đơn "E2E" để không phải chờ giữa các bước */
export const relax = (db) =>
  db.query(
    "update court_bookings set created_at = now() - interval '10 minutes' where buyer_name like 'E2E %'",
  );

/** Admin tạm (vai trò super-admin) đăng nhập sẵn; trả `{ token, id }` */
export async function createAdmin(db, stamp) {
  const id = randomUUID();
  const password = randomBytes(12).toString("hex");
  const email = `e2e-admin-${stamp}-${randomBytes(2).toString("hex")}@datgio.test`;
  await db.query(
    "insert into users(id,full_name,email,password,created_at,updated_at) values($1,'E2E Admin',$2,$3,now(),now())",
    [id, email, await hash(password)],
  );
  const role = await db.query("select id from roles where name='super-admin' limit 1");
  await db.query(
    "insert into model_has_roles(role_id,model_type,model_id) values($1,'App\\Models\\User',$2)",
    [role.rows[0].id, id],
  );
  const login = await call("POST", "/auth/staff/login", null, { login: email, password });
  return { token: login.json?.accessToken ?? login.json?.tokens?.accessToken, id };
}

/** Đăng ký khách tạm qua OTP chế độ dev; trả `{ token, id }` hoặc `{ error }` */
export async function registerCustomer(phone, fullName) {
  await call("POST", "/auth/customers/otp", null, { phone });
  const verify = await call("POST", "/auth/customers/otp/verify", null, { phone, code: "123456" });
  if (verify.json?.status !== "new") return { error: show(verify) };
  const registered = await call("POST", "/auth/customers/register", null, {
    registrationToken: verify.json.registrationToken,
    fullName,
    dateOfBirth: "1995-05-05",
  });
  const token = registered.json?.accessToken ?? registered.json?.tokens?.accessToken;
  if (!token) return { error: show(registered) };
  const id = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;
  return { token, id };
}

/** Tìm ngày xa (40 ngày trở đi) còn ít nhất `need` khung giờ trống trong ngày ở một sân chơi; trả `{ day, units }` */
export async function findFreeDay(need = 6, court = COURT) {
  for (let offset = 40; offset < 100; offset++) {
    const day = vnDate(offset);
    const availability = await call("GET", `/courts/${court}/availability?date=${day}`);
    const units = (availability.json?.units ?? []).map((unit) => ({
      id: unit.id,
      name: unit.name,
      cells: unit.cells.filter((c) => c.state === "free" && c.start >= 360 && c.start <= 1140),
    }));
    if (units.some((unit) => unit.cells.length >= need)) return { day, units };
  }
  return null;
}

export const slotOf = (unitId, day, cell) => ({
  unitId,
  date: day,
  startMinute: cell.start,
  endMinute: cell.end,
});

/**
 * Dọn mọi dữ liệu "E2E" (đơn, mã giảm giá, gói, huấn luyện viên, khách, admin tạm) kể cả khi kịch bản lỗi giữa chừng.
 * Mỗi bước tự bắt lỗi để một bước hỏng không chặn các bước sau.
 */
export async function cleanup(db, { phones = [], adminIds = [] } = {}) {
  console.log("\nDọn dẹp");
  const step = async (label, sql, params = []) => {
    try {
      const result = await db.query(sql, params);
      return result.rowCount;
    } catch (error) {
      console.log(`  (${label}: ${error.message.slice(0, 80)})`);
      return 0;
    }
  };
  await step(
    "đơn",
    "delete from court_bookings where buyer_name like 'E2E %' or buyer_phone = any($1)",
    [phones],
  );
  await step(
    "gói đã bán",
    "delete from court_customer_packages where plan_id in (select id from court_package_plans where name like 'E2E %')",
  );
  await step("gói", "delete from court_package_plans where name like 'E2E %'");
  await step("mã giảm giá", "delete from court_coupons where code like 'E2E%'");
  await step("huấn luyện viên", "delete from court_coaches where name like 'E2E %'");
  for (const phone of phones) {
    try {
      await db.query("delete from customers where phone=$1", [phone]);
    } catch {
      await step(
        "khách (xoá mềm)",
        "update customers set deleted_at=now(), phone='DEL'||substr(md5(id::text),1,16) where phone=$1",
        [phone],
      );
    }
  }
  if (adminIds.length) {
    await step("vai trò", "delete from model_has_roles where model_id = any($1)", [adminIds]);
    await step("admin tạm", "delete from users where id = any($1)", [adminIds]);
  }
  const left = await db.query(
    "select (select count(*) from court_bookings where buyer_name like 'E2E %') b, (select count(*) from court_coupons where code like 'E2E%') c, (select count(*) from court_package_plans where name like 'E2E %') p, (select count(*) from court_coaches where name like 'E2E %') h",
  );
  console.log(
    `  còn lại: đơn ${left.rows[0].b}, mã ${left.rows[0].c}, gói ${left.rows[0].p}, huấn luyện viên ${left.rows[0].h}`,
  );
}
