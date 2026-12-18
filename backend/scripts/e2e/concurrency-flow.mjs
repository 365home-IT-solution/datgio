/**
 * Kiểm thử đặt cùng lúc và giới hạn đăng nhập: nhiều người đặt MỘT khung giờ cùng lúc chỉ một người thành công và không
 * trùng trong database; mã giảm giá giới hạn lượt và gói còn một buổi cũng chỉ dùng được một lần dù bị gọi song song;
 * webhook ngân hàng gửi trùng song song không thu tiền hai lần; đăng nhập sai liên tục bị chặn.
 * Chạy: `npm run e2e:concurrency` (backend đang chạy, cổng mặc định 4000).
 *
 * AN TOÀN: chỉ chạy khi DATABASE_URL trỏ vào máy này; dữ liệu thử tên "E2E ..." được dọn sạch ở cuối kể cả khi lỗi.
 * Bước webhook cần backend chạy với `PAY2S_WEBHOOK_TOKEN` (≥ 16 ký tự) và kịch bản chạy với cùng giá trị.
 */
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import {
  COURT,
  autoConfirmSetup,
  call,
  cleanup,
  connectDb,
  createAdmin,
  findFreeDay,
  registerCustomer,
  relax,
  runner,
  show,
  slotOf,
} from "./lib.mjs";

const db = await connectDb();
/** Trả lựa chọn thanh toán và tính năng gói của đối tác về như cũ (đặt ở phần 5) */
let autoRestore = null;
const t = runner();
const stamp = Date.now().toString().slice(-6);
const PARALLEL = 12;
const guestPhone = (i) => `0918${stamp.slice(-4)}${String(i).padStart(2, "0")}`;
const phones = Array.from({ length: PARALLEL }, (_, i) => guestPhone(i));
const phoneC = `09181${stamp.slice(-5)}`;
const adminIds = [];

/**
 * Các đường dẫn đặt sân khách vãng lai và đăng nhập có giới hạn 20 lượt mỗi phút mỗi IP (ThrottlerGuard). Lần chạy trước (hoặc
 * phần trước của lần này) có thể đã dùng hết; chờ tới khi không còn 429 để phép đo không bị lệch.
 */
async function waitForThrottle(label, method, path, body) {
  const started = Date.now();
  while (Date.now() - started < 75_000) {
    const probe = await call(method, path, null, body);
    if (probe.status !== 429) return;
    if (Date.now() - started < 1000)
      console.log(`  chờ bộ giới hạn tần suất của ${label} hết hiệu lực (tối đa 75 giây)...`);
    await sleep(3000);
  }
}

const countCells = async (unitId, day, startMinute) =>
  Number(
    (
      await db.query(
        `select count(*) from court_booking_slots s join court_bookings b on b.id = s.booking_id
         where s.unit_id=$1 and s.slot_date=$2 and s.start_minute=$3 and s.status='active' and b.status in ('pending','confirmed','completed')`,
        [unitId, day, startMinute],
      )
    ).rows[0].count,
  );

/** Cho các đơn chờ hết hạn (nhả khung giờ) và nới giới hạn IP giữa các phần để từng phần đo độc lập */
async function reset(token) {
  await db.query(
    "update court_bookings set expires_at = now() - interval '1 minute' where buyer_name like 'E2E %' and status = 'pending'",
  );
  await call("GET", "/court-bookings?page=1&limit=1", token); // lượt xem danh sách dọn đơn quá hạn
  await relax(db);
}

async function main() {
  const health = await call("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) {
    console.error(`Backend không phản hồi tại ${process.env.API_URL ?? "http://127.0.0.1:4000"}.`);
    process.exit(2);
  }
  t.section("Chuẩn bị");
  const admin = await createAdmin(db, stamp);
  adminIds.push(admin.id);
  const C = await registerCustomer(phoneC, "E2E Khach C");
  t.check("admin tạm và một khách tạm", Boolean(admin.token && C.token), C.error);
  const free = await findFreeDay(6);
  t.check("có ngày còn đủ khung giờ trống", Boolean(free));
  if (!admin.token || !C.token || !free) throw new Error("Chuẩn bị thất bại.");
  const { day, units } = free;
  const main = units.find((u) => u.cells.length >= 6);
  const cells = main.cells;
  const slot = (i) => slotOf(main.id, day, cells[i]);

  /* ---------- 1. Nhiều khách vãng lai cùng đặt một khung giờ ---------- */
  t.section(`1. ${PARALLEL} khách vãng lai cùng đặt MỘT khung giờ cùng lúc`);
  await waitForThrottle("đặt sân vãng lai", "POST", "/guest/court-bookings", {});
  await relax(db);
  const race = await Promise.all(
    phones.map((phone, i) =>
      call("POST", "/guest/court-bookings", null, {
        courtId: COURT,
        slots: [slot(0)],
        buyer: { name: `E2E Khach ${i}`, phone },
      }),
    ),
  );
  const codes = race.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
  console.log(`  kết quả các lệnh gọi: ${JSON.stringify(codes)}`);
  t.check("đúng một người đặt được (201)", (codes[201] ?? 0) === 1, JSON.stringify(codes));
  t.check(
    "không lệnh nào bị lỗi máy chủ (5xx)",
    Object.keys(codes).every((c) => Number(c) < 500),
    JSON.stringify(codes),
  );
  t.check(
    "database chỉ có một đơn giữ khung giờ đó",
    (await countCells(main.id, day, cells[0].start)) === 1,
    String(await countCells(main.id, day, cells[0].start)),
  );

  /* ---------- 2. Admin tạo đơn tại quầy cùng một khung giờ ---------- */
  t.section(`2. ${PARALLEL} đơn tại quầy (admin) cùng một khung giờ cùng lúc`);
  const adminRace = await Promise.all(
    phones.map((phone, i) =>
      call("POST", "/admin/court-bookings", admin.token, {
        courtId: COURT,
        slots: [slot(1)],
        buyer: { name: `E2E Quay ${i}`, phone },
      }),
    ),
  );
  const adminCodes = adminRace.reduce(
    (acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }),
    {},
  );
  console.log(`  kết quả các lệnh gọi: ${JSON.stringify(adminCodes)}`);
  t.check(
    "đúng một đơn tại quầy tạo được",
    (adminCodes[201] ?? 0) === 1,
    JSON.stringify(adminCodes),
  );
  t.check(
    "không lệnh nào bị lỗi máy chủ (5xx)",
    Object.keys(adminCodes).every((c) => Number(c) < 500),
    JSON.stringify(adminCodes),
  );
  t.check(
    "database chỉ có một đơn giữ khung giờ đó",
    (await countCells(main.id, day, cells[1].start)) === 1,
  );

  /* ---------- 3. Mã giảm giá giới hạn một lượt ---------- */
  t.section(`3. Mã giảm giá giới hạn 1 lượt, ${PARALLEL} khách dùng cùng lúc`);
  await reset(C.token);
  const code = `E2ECC${stamp}`;
  const coupon = await call("POST", "/admin/court-coupons", admin.token, {
    code,
    name: "E2E ma gioi han",
    type: "fixed",
    value: 10000,
    applyType: "all_courts",
    usageLimit: 1,
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  t.check("admin tạo mã giới hạn 1 lượt", coupon.status === 201, show(coupon));
  const couponRace = await Promise.all(
    phones.map((phone, i) =>
      call("POST", "/guest/court-bookings", null, {
        courtId: COURT,
        slots: [slot(2 + (i % 3))],
        buyer: { name: `E2E Ma ${i}`, phone },
        couponCodes: [code],
      }),
    ),
  );
  const used = Number(
    (await db.query("select used_count from court_coupons where code=$1", [code])).rows[0]
      ?.used_count,
  );
  const withCoupon = Number(
    (
      await db.query(
        "select count(*) from court_bookings where buyer_name like 'E2E Ma %' and coupon_discount > 0",
      )
    ).rows[0].count,
  );
  console.log(`  lượt dùng ghi nhận: ${used}; đơn có giảm giá: ${withCoupon}`);
  t.check("lượt dùng của mã không vượt giới hạn 1", used <= 1, String(used));
  t.check("không có quá một đơn được giảm bằng mã", withCoupon <= 1, String(withCoupon));
  t.check(
    "không lệnh nào bị lỗi máy chủ (5xx)",
    couponRace.every((r) => r.status < 500),
    JSON.stringify(couponRace.map((r) => r.status)),
  );

  /* ---------- 4. Gói còn một buổi ---------- */
  t.section("4. Gói chỉ còn 1 buổi, khách dùng cùng lúc nhiều lần");
  await reset(C.token);
  const plan = await call("POST", "/admin/court-packages/plans", admin.token, {
    courtId: COURT,
    unitIds: [],
    name: "E2E Goi 1 buoi",
    sessionsCount: 1,
    price: 50000,
    validityDays: 30,
    isActive: true,
  });
  await call("POST", "/admin/court-packages/sell", admin.token, {
    planId: plan.json?.id,
    customerId: C.id,
  });
  const pack = ((await call("GET", "/court-my-packages", C.token)).json?.items ?? []).find(
    (p) => p.name === "E2E Goi 1 buoi",
  );
  t.check("khách C có gói 1 buổi", pack?.sessionsRemaining === 1, JSON.stringify(pack));
  const packRace = await Promise.all(
    [3, 4, 5, 2, 1].map((i) =>
      call("POST", "/court-bookings", C.token, {
        courtId: COURT,
        slots: [slot(i === 1 ? 5 : i)],
        customerPackageId: pack?.id,
      }),
    ),
  );
  const covered = packRace.filter((r) => r.status === 201 && r.json?.totalAmount === 0).length;
  const remaining = (await call("GET", "/court-my-packages", C.token)).json?.items?.find(
    (p) => p.id === pack?.id,
  )?.sessionsRemaining;
  console.log(`  đơn được gói chi trả: ${covered}; số buổi còn lại: ${remaining}`);
  t.check(
    "gói 1 buổi chỉ chi trả cho tối đa một đơn",
    covered <= 1,
    JSON.stringify(packRace.map((r) => r.status)),
  );
  t.check("số buổi còn lại không âm", remaining >= 0, String(remaining));
  t.check(
    "không lệnh nào bị lỗi máy chủ (5xx)",
    packRace.every((r) => r.status < 500),
    JSON.stringify(packRace.map((r) => r.status)),
  );

  /* ---------- 5. Webhook ngân hàng gửi trùng song song ---------- */
  t.section("5. Webhook ngân hàng gửi cùng một giao dịch song song");
  const token = process.env.PAY2S_WEBHOOK_TOKEN;
  if (!token) {
    console.log(
      "  bỏ qua: đặt PAY2S_WEBHOOK_TOKEN (cùng giá trị với bản backend đang chạy, ít nhất 16 ký tự) để chạy phần này",
    );
  } else {
    const auto = await autoConfirmSetup(db, COURT);
    autoRestore = auto.restore;
    await reset(C.token);
    await waitForThrottle("đặt sân vãng lai", "POST", "/guest/court-bookings", {});
    const g = await call("POST", "/guest/court-bookings", null, {
      courtId: COURT,
      slots: [slot(5)],
      buyer: { name: "E2E Webhook", phone: phoneC.replace("09181", "09182") },
    });
    const total = Number(g.json?.payment?.total);
    t.check("tạo đơn vãng lai để thử webhook", g.status === 201 && total > 0, show(g));
    if (g.status === 201) {
      const hook = () =>
        call(
          "POST",
          "/webhooks/pay2s",
          null,
          {
            transactions: [
              {
                id: `e2e-par-${stamp}`,
                transferAmount: total,
                content: g.json.code,
                transferType: "IN",
                ...(auto.account && { accountNumber: auto.account }),
              },
            ],
          },
          { Authorization: `Bearer ${token}` },
        );
      const results = await Promise.all(Array.from({ length: 10 }, hook));
      const payments = Number(
        (
          await db.query(
            "select count(*) from court_booking_payments p join court_bookings b on b.id=p.booking_id where b.code=$1 and p.kind='payment'",
            [g.json.code],
          )
        ).rows[0].count,
      );
      const paid = Number(
        (await db.query("select paid_amount from court_bookings where code=$1", [g.json.code]))
          .rows[0].paid_amount,
      );
      t.check(
        "10 webhook trùng song song chỉ ghi nhận một khoản thu",
        payments === 1,
        `số khoản thu: ${payments}`,
      );
      t.check(
        "số tiền đã thu bằng đúng tổng đơn, không gấp bội",
        paid === total,
        `đã thu ${paid}, tổng ${total}`,
      );
      t.check(
        "không webhook nào bị lỗi máy chủ (5xx)",
        results.every((r) => r.status < 500),
        JSON.stringify(results.map((r) => r.status)),
      );
    }
  }

  /* ---------- 6. Tải nhẹ các API đọc ---------- */
  t.section("6. Tải nhẹ: 100 lượt xem lưới giờ và 50 báo giá (khách đăng nhập) cùng lúc");
  const timed = async (fn) => {
    const start = performance.now();
    const result = await fn();
    return { status: result.status, ms: performance.now() - start };
  };
  const percentile = (values, q) =>
    [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))];
  const reads = await Promise.all(
    Array.from({ length: 100 }, () =>
      timed(() => call("GET", `/courts/${COURT}/availability?date=${day}`)),
    ),
  );
  const quotes = await Promise.all(
    Array.from({ length: 50 }, () =>
      timed(() =>
        call("POST", "/court-bookings/quote", C.token, { courtId: COURT, slots: [slot(0)] }),
      ),
    ),
  );
  for (const [label, rows] of [
    ["xem lưới giờ", reads],
    ["báo giá", quotes],
  ]) {
    const ms = rows.map((r) => r.ms);
    console.log(
      `  ${label}: p50 ${Math.round(percentile(ms, 0.5))} ms, p95 ${Math.round(percentile(ms, 0.95))} ms, lớn nhất ${Math.round(Math.max(...ms))} ms`,
    );
    t.check(
      `${label}: mọi lệnh trả 200/201, không bị 429 hay 5xx`,
      rows.every((r) => r.status === 200 || r.status === 201),
      JSON.stringify(rows.map((r) => r.status)),
    );
    t.check(
      `${label}: p95 dưới 3 giây`,
      percentile(ms, 0.95) < 3000,
      `p95 ${Math.round(percentile(ms, 0.95))} ms`,
    );
  }

  /* ---------- 7. Đăng nhập sai liên tục ---------- */
  t.section("7. Đăng nhập sai liên tục bị chặn");
  await waitForThrottle("đăng nhập", "POST", "/auth/customers/login", {
    phone: "0900000000",
    password: "x",
  });
  const attempts = [];
  for (let i = 0; i < 30; i++) {
    attempts.push(
      await call("POST", "/auth/customers/login", null, {
        phone: phoneC,
        password: `sai-mat-khau-${i}`,
      }),
    );
  }
  const first429 = attempts.findIndex((r) => r.status === 429);
  console.log(`  30 lần đăng nhập sai: bị chặn (429) từ lần thứ ${first429 + 1 || "không có"}`);
  t.check(
    "đăng nhập sai liên tục bị chặn (429) trong 30 lần",
    first429 >= 0,
    JSON.stringify(attempts.map((r) => r.status)),
  );
  t.check(
    "các lần sai đầu trả 401, không lộ thông tin tài khoản",
    attempts[0].status === 401 && attempts[0].json?.code === "invalid_credentials",
    show(attempts[0]),
  );
}

try {
  await main();
} catch (error) {
  t.fail(`Dừng giữa chừng: ${error.message}`);
  console.log(`\nLỖI: ${error.message}`);
} finally {
  await autoRestore?.();
  await cleanup(db, { phones: [...phones, phoneC, phoneC.replace("09181", "09182")], adminIds });
  await db.end();
}
process.exit(t.summary());
