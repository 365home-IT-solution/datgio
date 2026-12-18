/**
 * Kiểm thử đầu cuối luồng đặt sân qua API thật: đặt, trùng giờ, thanh toán, đổi giờ, huỷ và hoàn tiền, nhận trả sân,
 * khách vãng lai, phân quyền. Chạy: `npm run e2e:booking` (backend phải đang chạy, cổng mặc định 4000).
 *
 * AN TOÀN: chỉ chạy khi DATABASE_URL trỏ vào máy này (localhost, 127.0.0.1). Script tự tạo admin và khách tạm, đặt các đơn
 * mang tên "E2E ..." rồi dọn sạch ở cuối kể cả khi lỗi. Cần OTP_MODE=dev (mã OTP 6 số bất kỳ) để đăng ký khách tạm.
 *
 * Biến tuỳ chọn: API_URL (mặc định http://127.0.0.1:4000), E2E_COURT (mã sân, mặc định 4), E2E_SLOW=1 (thêm kiểm tra
 * đơn tự huỷ khi quá hạn, mất khoảng 80 giây).
 */
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import "dotenv/config";
import { hash } from "@node-rs/argon2";
import pg from "pg";
import { autoConfirmSetup } from "./lib.mjs";

const API = process.env.API_URL ?? "http://127.0.0.1:4000";
const COURT = Number(process.env.E2E_COURT ?? 4);
const SLOW = process.env.E2E_SLOW === "1";

const dbUrl = new URL(process.env.DATABASE_URL ?? "postgres://invalid");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(dbUrl.hostname)) {
  console.error(`Từ chối chạy: DATABASE_URL trỏ tới "${dbUrl.hostname}", không phải máy này.`);
  process.exit(2);
}

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
});
await db.connect();
if (process.env.DATABASE_SCHEMA && process.env.DATABASE_SCHEMA !== "public") {
  await db.query(`set search_path to "${process.env.DATABASE_SCHEMA.replace(/"/g, "")}"`);
}

/* ---------- tiện ích ---------- */
let pass = 0;
const failures = [];
const check = (name, ok, detail = "") => {
  if (ok) {
    pass++;
    console.log(`  PASS ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL ${name}${detail ? `\n       ${String(detail).slice(0, 300)}` : ""}`);
  }
};
const section = (title) => console.log(`\n${title}`);
const show = (r) => `HTTP ${r.status} ${JSON.stringify(r.json)}`;

async function call(method, path, token, body, headers = {}) {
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

const vnDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
};

/** Trả lựa chọn thanh toán và tính năng gói của đối tác về như cũ (đặt ở phần 9) */
let autoRestore = null;
const stamp = Date.now().toString().slice(-6);
const phoneA = `09160${stamp.slice(-5)}`;
const phoneB = `09161${stamp.slice(-5)}`;
const phoneG = `09162${stamp.slice(-5)}`;
const NAME = "E2E";
const ids = { adminUser: randomUUID(), customers: [] };

/**
 * Đặt sân bị giới hạn theo IP (20 giây giữa hai đơn, tối đa 3 đơn chờ). Mọi lệnh gọi của kịch bản đến từ cùng một IP nên
 * lùi giờ tạo của các đơn "E2E" để kiểm thử không phải chờ; đúng quy tắc được kiểm riêng ở bước 2b.
 */
const relax = () =>
  db.query(
    "update court_bookings set created_at = now() - interval '10 minutes' where buyer_name like 'E2E %'",
  );

/* ---------- dọn dẹp ---------- */
async function cleanup() {
  section("Dọn dẹp");
  try {
    const phones = [phoneA, phoneB, phoneG];
    const bookings = await db.query(
      "select id from court_bookings where buyer_phone = any($1) or buyer_name like 'E2E %'",
      [phones],
    );
    for (const row of bookings.rows) {
      await db.query("delete from court_bookings where id=$1", [row.id]);
    }
    for (const phone of phones) {
      try {
        await db.query("delete from customers where phone=$1", [phone]);
      } catch (error) {
        await db.query(
          "update customers set deleted_at=now(), phone='DEL'||substr(md5(id::text),1,16) where phone=$1",
          [phone],
        );
        console.log(
          `  (khách ${phone} có dữ liệu liên quan, đã xoá mềm: ${error.message.slice(0, 60)})`,
        );
      }
    }
    await db.query("delete from model_has_roles where model_id=$1", [ids.adminUser]);
    await db.query("delete from users where id=$1", [ids.adminUser]);
    const left = await db.query(
      "select (select count(*) from court_bookings where buyer_phone = any($1)) b, (select count(*) from customers where phone = any($1)) c, (select count(*) from users where id=$2) u",
      [phones, ids.adminUser],
    );
    console.log(
      `  còn lại: đơn ${left.rows[0].b}, khách ${left.rows[0].c}, admin tạm ${left.rows[0].u}`,
    );
  } catch (error) {
    console.log(`  LỖI khi dọn: ${error.message}`);
  }
}

/* ---------- chạy ---------- */
async function main() {
  const health = await call("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) {
    console.error(`Backend không phản hồi tại ${API}. Chạy "npm run start:dev" trước.`);
    process.exit(2);
  }

  section("Chuẩn bị: admin tạm và hai khách tạm");
  const adminPassword = randomBytes(12).toString("hex");
  const adminEmail = `e2e-admin-${stamp}@datgio.test`;
  await db.query(
    "insert into users(id,full_name,email,password,created_at,updated_at) values($1,$2,$3,$4,now(),now())",
    [ids.adminUser, `${NAME} Admin`, adminEmail, await hash(adminPassword)],
  );
  const role = await db.query("select id from roles where name='super-admin' limit 1");
  await db.query(
    "insert into model_has_roles(role_id,model_type,model_id) values($1,'App\\Models\\User',$2)",
    [role.rows[0].id, ids.adminUser],
  );
  const adminLogin = await call("POST", "/auth/staff/login", null, {
    login: adminEmail,
    password: adminPassword,
  });
  const admin = adminLogin.json?.accessToken ?? adminLogin.json?.tokens?.accessToken;
  check("đăng nhập admin tạm", Boolean(admin), show(adminLogin));

  async function registerCustomer(phone, fullName) {
    const otp = await call("POST", "/auth/customers/otp", null, { phone });
    const verify = await call("POST", "/auth/customers/otp/verify", null, {
      phone,
      code: "123456",
    });
    if (verify.json?.status !== "new") return { error: `OTP: ${show(otp)} | ${show(verify)}` };
    const registered = await call("POST", "/auth/customers/register", null, {
      registrationToken: verify.json.registrationToken,
      fullName,
      dateOfBirth: "1995-05-05",
    });
    const token = registered.json?.accessToken ?? registered.json?.tokens?.accessToken;
    return token ? { token } : { error: show(registered) };
  }
  const A = await registerCustomer(phoneA, `${NAME} Khach A`);
  const B = await registerCustomer(phoneB, `${NAME} Khach B`);
  check("đăng ký khách A (OTP dev)", Boolean(A.token), A.error);
  check("đăng ký khách B (OTP dev)", Boolean(B.token), B.error);
  if (!admin || !A.token || !B.token) throw new Error("Chuẩn bị thất bại, dừng kiểm thử.");

  section("Tìm khung giờ trống trong tương lai");
  let day = null;
  let cells = [];
  let unit = null;
  for (let offset = 40; offset < 80 && !day; offset++) {
    const date = vnDate(offset);
    const availability = await call("GET", `/courts/${COURT}/availability?date=${date}`);
    for (const u of availability.json?.units ?? []) {
      const free = u.cells.filter((c) => c.state === "free" && c.start >= 360 && c.start <= 1140);
      if (free.length >= 5) {
        day = date;
        unit = u;
        cells = free;
        break;
      }
    }
  }
  check(
    `có ngày còn ≥ 5 khung giờ trống ở sân ${COURT}`,
    Boolean(day),
    "không tìm thấy trong 40 ngày",
  );
  if (!day) throw new Error("Không có khung giờ trống để thử.");
  const slotOf = (cell) => ({
    unitId: unit.id,
    date: day,
    startMinute: cell.start,
    endMinute: cell.end,
  });
  const [c1, c2, c3, c4, c5] = cells;
  console.log(`  dùng ${unit.name}, ngày ${day}`);

  section("1. Báo giá và đặt sân (khách A)");
  const quote = await call("POST", "/court-bookings/quote", A.token, {
    courtId: COURT,
    slots: [slotOf(c1)],
  });
  const q1 = quote.json;
  check(
    "báo giá: tạm tính bằng giá khung giờ",
    (quote.status === 201 || quote.status === 200) && q1?.subtotal === c1.price,
    show(quote),
  );
  check(
    "báo giá: tổng = tạm tính − khuyến mãi",
    q1?.total === q1?.subtotal - q1?.promotionDiscount - q1?.systemDiscount - q1?.couponDiscount,
    show(quote),
  );
  check(
    "lưới giờ: mọi ô có khoản giảm hợp lệ (0 đến giá khung)",
    unit.cells.every(
      (c) => Number.isInteger(c.discount) && c.discount >= 0 && c.discount <= (c.price ?? 0),
    ),
    JSON.stringify(unit.cells.slice(0, 2)),
  );
  // Danh sách sân của khách có cờ khuyến mãi (như `has_promotion` của 365sport) và đúng với lưới giờ hôm nay
  const categories = await call("GET", "/sport-categories");
  const lists = await Promise.all(
    (categories.json ?? []).map((category) => call("GET", `/sport-categories/${category.slug}`)),
  );
  const listed = lists.flatMap((result) => result.json?.courts ?? []).find((c) => c.id === COURT);
  const todayGrid = await call("GET", `/courts/${COURT}/availability?date=${vnDate(0)}`);
  const promoToday = (todayGrid.json?.units ?? []).some((u) =>
    u.cells.some((c) => c.state !== "past" && c.discount > 0),
  );
  check(
    "danh sách sân: có cờ khuyến mãi boolean, bật khi sân có ô đang giảm hôm nay",
    typeof listed?.hasPromotion === "boolean" && (!promoToday || listed.hasPromotion === true),
    JSON.stringify({ listed: listed?.hasPromotion, promoToday }),
  );
  // Tìm sân còn trống theo ngày và khoảng giờ (như `time_type=slot` của 365sport): khung giờ chỉ cần giao với khoảng tìm
  const clock = (minute) =>
    `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  const findFree = (date, from, to) =>
    call("GET", `/courts/available?date=${date}&timeFrom=${from}&timeTo=${to}`);
  const exact = await findFree(day, clock(c1.start), clock(c1.end));
  const overlap = await findFree(day, clock(Math.max(0, c1.start - 30)), clock(c1.start + 15));
  const outside = await findFree(day, "00:00", "00:30");
  {
    check(
      "tìm sân trống: đúng khung giờ trống thì có sân",
      exact.status === 200 && exact.json?.courtIds?.includes(COURT),
      show(exact),
    );
    check(
      "tìm sân trống: khoảng giờ chỉ giao một phần khung giờ vẫn có sân (overlap, không cần nằm gọn)",
      overlap.status === 200 && overlap.json?.courtIds?.includes(COURT),
      show(overlap),
    );
    check(
      "tìm sân trống: khoảng giờ không có khung nào thì không có sân",
      outside.status === 200 && !outside.json?.courtIds?.includes(COURT),
      show(outside),
    );
  }
  const badOrder = await findFree(day, "20:00", "18:00");
  const badClock = await findFree(day, "25:00", "26:00");
  const noDate = await call("GET", "/courts/available?timeFrom=18:00&timeTo=20:00");
  check(
    "tìm sân trống: giờ ngược, giờ sai hoặc thiếu ngày bị từ chối (400)",
    badOrder.status === 400 && badClock.status === 400 && noDate.status === 400,
    `${badOrder.status}/${badClock.status}/${noDate.status}`,
  );
  // Khoản giảm hiện trên ô phải đúng bằng khuyến mãi khi báo giá chính khung đó (nếu có ô đang giảm trong 10 ngày tới)
  let promoChecked = false;
  for (let offset = 0; offset < 10 && !promoChecked; offset++) {
    const date = vnDate(offset);
    const grid = await call("GET", `/courts/${COURT}/availability?date=${date}`);
    for (const u of grid.json?.units ?? []) {
      const hit = u.cells.find((c) => c.state === "free" && c.discount > 0);
      if (!hit) continue;
      const q = await call("POST", "/court-bookings/quote", A.token, {
        courtId: COURT,
        slots: [{ unitId: u.id, date, startMinute: hit.start, endMinute: hit.end }],
      });
      check(
        `ô đang giảm ${hit.discount}đ khớp khuyến mãi khi báo giá (${date} ${hit.start})`,
        q.json?.promotionDiscount === hit.discount && q.json?.subtotal === hit.price,
        show(q),
      );
      // Đơn tạo tại quầy cũng giảm theo khuyến mãi (như `OrderForm` của 365sport): xem trước và đơn thật khớp giá trên lưới
      const slot = { unitId: u.id, date, startMinute: hit.start, endMinute: hit.end };
      const adminPreview = await call("POST", "/admin/court-bookings/preview", admin, {
        courtId: COURT,
        slots: [slot],
      });
      check(
        `tạo đơn tại quầy: xem trước trừ khuyến mãi ${hit.discount}đ như lưới giờ`,
        adminPreview.json?.promotionDiscount === hit.discount &&
          adminPreview.json?.total === hit.price - hit.discount,
        show(adminPreview),
      );
      await relax();
      const counter = await call("POST", "/admin/court-bookings", admin, {
        courtId: COURT,
        slots: [slot],
        buyer: { name: `${NAME} Quay Giam Gia`, phone: phoneG },
      });
      const stored = await db.query(
        "select total_amount, promotion_discount from court_bookings where code = $1",
        [counter.json?.code],
      );
      check(
        "tạo đơn tại quầy: tiền đơn đã lưu bằng giá sau khuyến mãi",
        counter.status === 201 &&
          Number(stored.rows[0]?.total_amount) === hit.price - hit.discount &&
          Number(stored.rows[0]?.promotion_discount) === hit.discount,
        `${show(counter).slice(0, 160)} ${JSON.stringify(stored.rows[0])}`,
      );
      promoChecked = true;
      break;
    }
  }
  if (!promoChecked)
    console.log("  bỏ qua so khớp khuyến mãi: không có ô giảm giá trong 10 ngày tới");
  await relax();
  const create1 = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slotOf(c1)],
  });
  const b1 = create1.json;
  check(
    "tạo đơn: chờ thanh toán",
    create1.status === 201 && b1?.status === "pending",
    show(create1),
  );
  check(
    "tổng tiền của đơn đúng bằng báo giá",
    Number(b1?.totalAmount) === q1?.total,
    `đơn ${b1?.totalAmount} ≠ báo giá ${q1?.total}`,
  );
  check(
    "đơn có hạn thanh toán và mã đơn",
    Boolean(b1?.code) && Boolean(b1?.expiresAt),
    show(create1),
  );

  section("2. Giới hạn đặt liên tiếp theo IP và chống đặt trùng");
  // Không lùi giờ: đơn A vừa tạo ở bước 1 nên IP này đang trong 20 giây chờ
  const cooldown = await call("POST", "/court-bookings", B.token, {
    courtId: COURT,
    slots: [slotOf(c1)],
  });
  check(
    "đặt ngay sau đơn trước bị 429 (booking_cooldown)",
    cooldown.status === 429 && cooldown.json?.code === "booking_cooldown",
    show(cooldown),
  );
  console.log("  chờ 21 giây để hết thời gian chờ thật (không lùi giờ trong database)...");
  await sleep(21_000);
  const dup = await call("POST", "/court-bookings", B.token, {
    courtId: COURT,
    slots: [slotOf(c1)],
  });
  check(
    "sau 21 giây đặt lại được: lỗi giờ khung đã có người đặt (409), không còn bị 429",
    dup.status === 409,
    show(dup),
  );
  const after = await call("GET", `/courts/${COURT}/availability?date=${day}`);
  const cellNow = after.json?.units
    ?.find((u) => u.id === unit.id)
    ?.cells.find((c) => c.timeSlotId === c1.timeSlotId);
  check(
    "lưới giờ báo khung đã đặt không còn trống",
    cellNow && cellNow.state !== "free",
    JSON.stringify(cellNow),
  );
  const bad = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [{ ...slotOf(c2), endMinute: c2.start }],
  });
  check("giờ kết thúc không sau giờ bắt đầu bị 400", bad.status === 400, show(bad));
  const past = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [{ ...slotOf(c2), date: vnDate(-3) }],
  });
  check("đặt ngày đã qua bị từ chối", past.status >= 400 && past.status < 500, show(past));
  const noAuth = await call("POST", "/court-bookings", null, {
    courtId: COURT,
    slots: [slotOf(c2)],
  });
  check("chưa đăng nhập không đặt được (401)", noAuth.status === 401, show(noAuth));

  section("3. Phân quyền dữ liệu");
  const otherRead = await call("GET", `/court-bookings/${b1.code}`, B.token);
  check(
    "khách B không xem được đơn của khách A",
    otherRead.status === 404 || otherRead.status === 403,
    show(otherRead),
  );
  const ownRead = await call("GET", `/court-bookings/${b1.code}`, A.token);
  check(
    "khách A xem được đơn của mình",
    ownRead.status === 200 && ownRead.json?.code === b1.code,
    show(ownRead),
  );
  const mine = await call("GET", "/court-bookings?page=1&limit=20", A.token);
  check(
    "danh sách đơn của A chỉ có đơn của A",
    mine.json?.items?.length === 1 && mine.json.items[0].code === b1.code,
    show(mine),
  );
  const adminAsCustomer = await call("GET", "/admin/court-bookings", A.token);
  check("khách gọi API admin bị 403", adminAsCustomer.status === 403, show(adminAsCustomer));
  const otherCancel = await call("POST", `/court-bookings/${b1.code}/cancel`, B.token, {});
  check(
    "khách B không huỷ được đơn của A",
    otherCancel.status === 404 || otherCancel.status === 403,
    show(otherCancel),
  );

  section("4. Đơn chưa thanh toán: khách không tự huỷ, admin huỷ thì nhả khung giờ");
  const cancelPending = await call("POST", `/court-bookings/${b1.code}/cancel`, A.token, {
    reason: "E2E huy don cho",
  });
  check(
    "khách không tự huỷ được đơn chưa thanh toán (409 cancel_unpaid)",
    cancelPending.status === 409 && cancelPending.json?.code === "cancel_unpaid",
    show(cancelPending),
  );
  const stillPending = await call("GET", `/court-bookings/${b1.code}`, A.token);
  check("đơn vẫn chờ thanh toán", stillPending.json?.status === "pending", show(stillPending));
  const adminCancel = await call("POST", `/admin/court-bookings/${b1.id}/cancel`, admin, {
    reason: "E2E admin huy don cho",
  });
  check(
    "admin cũng không huỷ được đơn chưa thanh toán (409)",
    adminCancel.status === 409 && adminCancel.json?.code === "cancel_unpaid",
    show(adminCancel),
  );
  // Đơn chờ quá hạn thanh toán thì tự huỷ; lượt xem danh sách đơn của khách dọn đơn quá hạn ngay
  await db.query("update court_bookings set expires_at = now() - interval '1 minute' where id=$1", [
    b1.id,
  ]);
  await call("GET", "/court-bookings?page=1&limit=1", A.token);
  const afterCancel = await call("GET", `/court-bookings/${b1.code}`, A.token);
  check(
    "đơn quá hạn thanh toán tự chuyển sang đã huỷ",
    afterCancel.json?.status === "cancelled",
    show(afterCancel),
  );
  const freed = await call("GET", `/courts/${COURT}/availability?date=${day}`);
  const cellFreed = freed.json?.units
    ?.find((u) => u.id === unit.id)
    ?.cells.find((c) => c.timeSlotId === c1.timeSlotId);
  check("khung giờ được nhả lại", cellFreed?.state === "free", JSON.stringify(cellFreed));

  section("5. Thanh toán, nhận hoàn tiền khi huỷ (khách A, đơn đã thu tiền)");
  await relax();
  const create2 = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slotOf(c2)],
  });
  const b2 = create2.json;
  check("tạo đơn thứ hai", create2.status === 201, show(create2));
  const collect = await call("POST", `/admin/court-bookings/${b2.id}/collect`, admin, {
    amount: b2.totalAmount,
    method: "bank_transfer",
  });
  check(
    "admin ghi nhận thu đủ tiền",
    collect.status === 201 || collect.status === 200,
    show(collect),
  );
  const paid = await call("GET", `/court-bookings/${b2.code}`, A.token);
  check(
    "đơn xác nhận, đã thu đủ",
    paid.json?.status === "confirmed" && Number(paid.json?.paidAmount) === Number(b2.totalAmount),
    show(paid),
  );
  const preview = await call("GET", `/court-bookings/${b2.code}/cancel-preview`, A.token);
  check(
    "xem trước huỷ: cần duyệt, có số tiền hoàn",
    preview.status === 200 &&
      preview.json?.canCancel === true &&
      preview.json?.immediate === false &&
      preview.json?.refundAmount > 0,
    show(preview),
  );
  const cancelPaid = await call("POST", `/court-bookings/${b2.code}/cancel`, A.token, {
    reason: "E2E huy don da tra",
  });
  check(
    "khách gửi yêu cầu huỷ (chờ duyệt)",
    (cancelPaid.status === 201 || cancelPaid.status === 200) &&
      cancelPaid.json?.requested !== false,
    show(cancelPaid),
  );
  const stillConfirmed = await call("GET", `/court-bookings/${b2.code}`, A.token);
  check(
    "đơn chưa huỷ cho tới khi admin duyệt",
    stillConfirmed.json?.status === "confirmed" &&
      stillConfirmed.json?.cancelRequest?.status === "pending",
    show(stillConfirmed),
  );
  const rejectNoNote = await call(
    "POST",
    `/admin/court-bookings/${b2.id}/cancel-request/reject`,
    admin,
    {},
  );
  check(
    "từ chối yêu cầu huỷ không có lý do bị từ chối (400)",
    rejectNoNote.status === 400,
    show(rejectNoNote),
  );
  const earlyNoShow = await call("PATCH", `/admin/court-bookings/${b2.id}`, admin, {
    status: "no_show",
  });
  check(
    "đánh dấu vắng mặt trước giờ chơi bị từ chối (409 no_show_too_early)",
    earlyNoShow.status === 409 && earlyNoShow.json?.code === "no_show_too_early",
    show(earlyNoShow),
  );
  const returnUnknown = await call("GET", "/guest/court-bookings/payos-return/123456789012");
  const returnBad = await call("GET", "/guest/court-bookings/payos-return/abc");
  check(
    "trang quay về PayOS: mã giao dịch lạ hoặc sai định dạng trả 404",
    returnUnknown.status === 404 && returnBad.status === 404,
    show(returnUnknown) + " | " + show(returnBad),
  );
  const approve = await call(
    "POST",
    `/admin/court-bookings/${b2.id}/cancel-request/approve`,
    admin,
    { note: "E2E duyet" },
  );
  check("admin duyệt yêu cầu huỷ", approve.status === 201 || approve.status === 200, show(approve));
  const refunds = await call("GET", "/admin/court-refunds?status=pending&q=" + b2.code, admin);
  const refund = refunds.json?.items?.find(
    (r) => r.code === b2.code || r.bookingCode === b2.code || r.booking?.code === b2.code,
  );
  check("khoản hoàn tiền xuất hiện ở danh sách chờ hoàn", Boolean(refund), show(refunds));
  if (refund) {
    const complete = await call(
      "POST",
      `/admin/court-refunds/${refund.id ?? refund.paymentId}/complete`,
      admin,
      { method: "bank_transfer", note: "E2E hoan tien" },
    );
    check(
      "admin xác nhận đã hoàn tiền",
      complete.status === 201 || complete.status === 200,
      show(complete),
    );
    const doneList = await call("GET", "/admin/court-refunds?status=pending&q=" + b2.code, admin);
    check(
      "khoản hoàn không còn ở danh sách chờ",
      (doneList.json?.items ?? []).length === 0,
      show(doneList),
    );
  }
  const cancelled2 = await call("GET", `/court-bookings/${b2.code}`, A.token);
  check("đơn đã huỷ sau khi duyệt", cancelled2.json?.status === "cancelled", show(cancelled2));

  section("6. Đổi giờ (khách A)");
  await relax();
  const create3 = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slotOf(c3)],
  });
  const b3 = create3.json;
  check("tạo đơn thứ ba", create3.status === 201, show(create3));
  await call("POST", `/admin/court-bookings/${b3.id}/collect`, admin, {
    amount: b3.totalAmount,
    method: "cash",
  });
  const dry = await call("POST", `/court-bookings/${b3.code}/reschedule`, A.token, {
    date: day,
    startMinute: c4.start,
    dryRun: true,
  });
  check(
    "đổi giờ thử (dryRun) trả khung giờ mới",
    dry.status === 201 || dry.status === 200,
    show(dry),
  );
  const real = await call("POST", `/court-bookings/${b3.code}/reschedule`, A.token, {
    date: day,
    startMinute: c4.start,
    dryRun: false,
  });
  check("đổi giờ thật thành công", real.status === 201 || real.status === 200, show(real));
  const moved = await call("GET", `/court-bookings/${b3.code}`, A.token);
  const activeSlots = (moved.json?.slots ?? []).filter((slot) => slot.status === "active");
  check(
    "đơn có đúng một khung giờ hiệu lực, ở giờ mới",
    activeSlots.length === 1 && activeSlots[0].startMinute === c4.start,
    `khung giờ hiệu lực: ${JSON.stringify(activeSlots.map((x) => x.startMinute))}, mong đợi ${c4.start}`,
  );
  check(
    "khung giờ cũ được đánh dấu đã huỷ trong đơn",
    (moved.json?.slots ?? []).some(
      (slot) => slot.status === "cancelled" && slot.startMinute === c3.start,
    ),
    JSON.stringify(moved.json?.slots?.map((x) => [x.startMinute, x.status])),
  );
  check(
    "tổng tiền sau đổi giờ không tăng (khách không phải trả thêm)",
    Number(moved.json?.totalAmount) <= Number(b3.totalAmount),
    `trước ${b3.totalAmount}, sau ${moved.json?.totalAmount}`,
  );
  const again = await call("POST", `/court-bookings/${b3.code}/reschedule`, A.token, {
    date: day,
    startMinute: c5.start,
    dryRun: false,
  });
  check(
    "khách chỉ tự đổi giờ một lần (lần hai bị từ chối)",
    again.status >= 400 && again.status < 500,
    show(again),
  );
  const oldFree = await call("GET", `/courts/${COURT}/availability?date=${day}`);
  const oldCell = oldFree.json?.units
    ?.find((u) => u.id === unit.id)
    ?.cells.find((c) => c.timeSlotId === c3.timeSlotId);
  check("khung giờ cũ được nhả sau khi đổi", oldCell?.state === "free", JSON.stringify(oldCell));

  section("7. Nhận sân và trả sân (admin)");
  const earlyCheckIn = await call("POST", `/admin/court-bookings/${b3.id}/check-in`, admin, {});
  check(
    "nhận sân ngoài khung giờ bị từ chối khi không ép",
    earlyCheckIn.status >= 400 && earlyCheckIn.status < 500,
    show(earlyCheckIn),
  );
  const forced = await call("POST", `/admin/court-bookings/${b3.id}/check-in`, admin, {
    force: true,
  });
  check("nhân viên ép nhận sân được", forced.status === 201 || forced.status === 200, show(forced));
  const out = await call("POST", `/admin/court-bookings/${b3.id}/check-out`, admin);
  check("trả sân → hoàn thành", out.status === 201 || out.status === 200, show(out));
  const done = await call("GET", `/court-bookings/${b3.code}`, A.token);
  check("đơn ở trạng thái hoàn thành", done.json?.status === "completed", show(done));

  section("8. Khách vãng lai (không đăng nhập)");
  await relax();
  const guestCreate = await call("POST", "/guest/court-bookings", null, {
    courtId: COURT,
    slots: [slotOf(c5)],
    buyer: { name: `${NAME} Khach Vang Lai`, phone: phoneG },
  });
  const g = guestCreate.json;
  check(
    "khách vãng lai tạo đơn không cần đăng nhập",
    guestCreate.status === 201 && g?.status === "pending",
    show(guestCreate),
  );
  if (g?.code) {
    const wrong = await call("GET", `/guest/court-bookings/${g.code}?phone=0900000000`);
    check("tra cứu sai số điện thoại bị 404", wrong.status === 404, show(wrong));
    const right = await call("GET", `/guest/court-bookings/${g.code}?phone=${phoneG}`);
    check(
      "tra cứu đúng số điện thoại thấy đơn",
      right.status === 200 && right.json?.code === g.code,
      show(right),
    );
    const byCode = await call("GET", `/guest/court-bookings/by-code/${g.code}`);
    const masked = `${phoneG.slice(0, 3)}****${phoneG.slice(-2)}`;
    check(
      "xem đơn công khai theo mã (không cần số điện thoại): thấy đơn, tên và số điện thoại bị che",
      byCode.status === 200 &&
        byCode.json?.code === g.code &&
        byCode.json?.buyer?.phone === masked &&
        !JSON.stringify(byCode.json).includes(phoneG),
      show(byCode),
    );
    const byCodeMissing = await call("GET", "/guest/court-bookings/by-code/S000000XXXXXX");
    check("mã đơn không có: 404", byCodeMissing.status === 404, show(byCodeMissing));
    const guestCancel = await call("POST", `/guest/court-bookings/${g.code}/cancel`, null, {
      phone: phoneG,
    });
    check("khách vãng lai không tự huỷ được", guestCancel.status >= 400, show(guestCancel));
  }

  section("9. Webhook ngân hàng (nếu đã cấu hình token)");
  // Tự xác nhận chỉ chạy khi đối tác chọn "SePay tự xác nhận" và gói có tính năng này: bật cho sân thử, trả lại ở cuối
  const auto = await autoConfirmSetup(db, COURT);
  autoRestore = auto.restore;
  const token = process.env.PAY2S_WEBHOOK_TOKEN;
  const gTotal = Number(g?.payment?.total ?? g?.totalAmount);
  if (!token || !g?.code) {
    console.log(
      "  bỏ qua: đặt PAY2S_WEBHOOK_TOKEN (cùng giá trị với bản backend đang chạy, ít nhất 16 ký tự) để kiểm tra phần này",
    );
  } else {
    check(
      "lấy được tổng tiền đơn vãng lai để thử webhook",
      Number.isFinite(gTotal) && gTotal > 0,
      show(guestCreate),
    );
    const hook = (id, amount, content, auth = `Bearer ${token}`) =>
      call(
        "POST",
        "/webhooks/pay2s",
        null,
        {
          transactions: [
            {
              id,
              transferAmount: amount,
              content,
              transferType: "IN",
              ...(auto.account && { accountNumber: auto.account }),
            },
          ],
        },
        { Authorization: auth },
      );
    const status = async () =>
      (await call("GET", `/guest/court-bookings/${g.code}?phone=${phoneG}`)).json;
    const wrongToken = await hook(`e2e-${stamp}-0`, gTotal, g.code, "Bearer sai-token");
    check("webhook sai token bị 401", wrongToken.status === 401, show(wrongToken));
    await hook(`e2e-${stamp}-1`, gTotal - 1000, g.code);
    const afterWrong = await status();
    check(
      "chuyển thiếu tiền không tự xác nhận đơn",
      afterWrong?.status === "pending",
      JSON.stringify(afterWrong).slice(0, 200),
    );
    const exact = await hook(`e2e-${stamp}-2`, gTotal, `thanh toan ${g.code}`);
    const afterExact = await status();
    check(
      "chuyển đúng số tiền thì tự xác nhận đơn",
      afterExact?.status === "confirmed",
      `${JSON.stringify(afterExact).slice(0, 160)} | webhook: ${show(exact)}`,
    );
    const replay = await hook(`e2e-${stamp}-2`, gTotal, `thanh toan ${g.code}`);
    const afterReplay = await status();
    const paid = Number(afterReplay?.payment?.paid ?? afterReplay?.paidAmount);
    check(
      "gửi lại cùng giao dịch không thu tiền hai lần",
      paid === gTotal,
      `đã thu ${paid}, tổng ${gTotal} | ${show(replay)}`,
    );
  }

  section("9b. Tự xác nhận chuyển khoản theo lựa chọn và gói của đối tác");
  const c7 = cells[6];
  if (!token || !auto.partnerId || !c7) {
    console.log(
      "  bỏ qua: cần PAY2S_WEBHOOK_TOKEN, sân thử thuộc một đối tác và còn khung giờ trống (sân của nền tảng luôn tự xác nhận)",
    );
  } else {
    await relax();
    const g2 = await call("POST", "/guest/court-bookings", null, {
      courtId: COURT,
      slots: [slotOf(c7)],
      buyer: { name: `${NAME} Khach Gate`, phone: phoneG },
    });
    const total2 = Number(g2.json?.payment?.total ?? g2.json?.totalAmount);
    check("tạo đơn thử cổng tự xác nhận", g2.status === 201 && total2 > 0, show(g2));
    if (g2.status === 201) {
      const code2 = g2.json.code;
      let n = 0;
      const pay = (accountNumber) =>
        call(
          "POST",
          "/webhooks/pay2s",
          null,
          {
            transactions: [
              {
                id: `e2e-${stamp}-g${++n}`,
                transferAmount: total2,
                content: code2,
                transferType: "IN",
                ...(accountNumber && { accountNumber }),
              },
            ],
          },
          { Authorization: `Bearer ${token}` },
        );
      const state = async () =>
        (await call("GET", `/guest/court-bookings/${code2}?phone=${phoneG}`)).json?.status;
      await auto.setChoice("bank_transfer_manual");
      await pay(auto.account);
      check("đối tác chọn thu tay thì không tự xác nhận", (await state()) === "pending");
      await auto.setChoice(null);
      await pay(auto.account);
      check("đối tác chưa chọn gì thì không tự xác nhận", (await state()) === "pending");
      await auto.setChoice("bank_transfer_sepay");
      if (auto.hasPlan) {
        await auto.setFeature(false);
        await pay(auto.account);
        check(
          "chọn SePay nhưng gói thiếu tính năng thì không tự xác nhận",
          (await state()) === "pending",
        );
        await auto.setFeature(true);
      }
      if (auto.account) {
        await pay("0000000000");
        check("tiền về tài khoản khác thì không tự xác nhận", (await state()) === "pending");
        await pay(null);
        check("webhook không có số tài khoản thì không tự xác nhận", (await state()) === "pending");
      }
      await pay(auto.account);
      check("đủ điều kiện và đúng tài khoản thì tự xác nhận", (await state()) === "confirmed");
      // Tiền về sau khi đơn đã huỷ: ghi khoản hoàn chờ xử lý và báo khách (như `order_late_payment_refund` của 365sport)
      await db.query("update court_bookings set status = 'cancelled' where code = $1", [code2]);
      const late = await pay(auto.account);
      const lateNote = await db.query(
        "select title from court_booking_notifications n join court_bookings b on b.id = n.booking_id where b.code = $1 and n.kind like 'booking_late_payment%'",
        [code2],
      );
      check(
        "tiền về sau khi đơn đã huỷ: khách nhận thông báo cần hoàn tiền",
        late.status === 200 && lateNote.rows.length === 1,
        `${late.status} ${JSON.stringify(late.json)} ${lateNote.rows.length}`,
      );
    }
  }

  if (SLOW) {
    section("10. Đơn quá hạn thanh toán tự huỷ (chậm, ~80 giây)");
    const c6 = cells[5];
    if (!c6) {
      console.log("  bỏ qua: không đủ khung giờ trống");
    } else {
      await relax();
      const create6 = await call("POST", "/court-bookings", A.token, {
        courtId: COURT,
        slots: [slotOf(c6)],
      });
      await db.query(
        "update court_bookings set expires_at = now() - interval '1 minute' where id=$1",
        [create6.json.id],
      );
      let status = "pending";
      for (let i = 0; i < 16 && status === "pending"; i++) {
        await sleep(5000);
        status = (await call("GET", `/court-bookings/${create6.json.code}`, A.token)).json?.status;
      }
      check(
        "đơn quá hạn tự huỷ trong vòng 80 giây",
        status === "cancelled",
        `trạng thái cuối: ${status}`,
      );
    }
  }
}

try {
  await main();
} catch (error) {
  failures.push(`Dừng giữa chừng: ${error.message}`);
  console.log(`\nLỖI: ${error.message}`);
} finally {
  await autoRestore?.();
  await cleanup();
  await db.end();
}
console.log(`\nKết quả: ${pass} đạt, ${failures.length} lỗi`);
if (failures.length) {
  failures.forEach((f) => console.log(`  - ${f}`));
  process.exit(1);
}
