/**
 * Kiểm thử đầu cuối khu đối tác của chủ sân (`/partner/portal/*`): phân quyền theo loại tài khoản, cách ly dữ liệu giữa
 * hai đối tác, sửa sân, đơn tại quầy, nhận/trả sân, gói dịch vụ hết hạn bị khoá (402).
 * Chạy: `npm run e2e:partner` (backend đang chạy, cổng mặc định 4000).
 *
 * AN TOÀN: chỉ chạy khi DATABASE_URL trỏ vào máy này. Tự tạo 3 đối tác, tài khoản đối tác, 2 sân và admin tên "E2E ..."
 * rồi dọn sạch ở cuối kể cả khi lỗi. Không đụng tới sân mẫu có sẵn (chỉ đọc vị trí, danh mục để sao chép sang sân tạm).
 */
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { hash } from "@node-rs/argon2";
import {
  call,
  cleanup,
  connectDb,
  createAdmin,
  registerCustomer,
  relax,
  runner,
  show,
  vnDate,
} from "./lib.mjs";

const db = await connectDb();
const t = runner();
const stamp = Date.now().toString().slice(-6);
const phoneCustomer = `09180${stamp.slice(-5)}`;
const adminIds = [];
const userIds = [];
const partnerIds = [];
let planCreated = null;

async function newPartner(label, subscription) {
  const partnerId = randomUUID();
  await db.query("insert into partners(id,name,created_at,updated_at) values($1,$2,now(),now())", [
    partnerId,
    `E2E Doi tac ${label}`,
  ]);
  partnerIds.push(partnerId);
  if (subscription) {
    await db.query(
      "insert into partner_subscriptions(partner_id,plan_id,status,is_trial,started_at,expires_at,created_at,updated_at) values($1,$2,'active',false,now() - interval '60 days',now() - interval '1 day',now(),now())",
      [partnerId, subscription],
    );
  }
  const userId = randomUUID();
  const password = randomBytes(12).toString("hex");
  const email = `e2e-partner-${label.toLowerCase()}-${stamp}@datgio.test`;
  await db.query(
    "insert into users(id,full_name,email,password,partner_id,created_at,updated_at) values($1,$2,$3,$4,$5,now(),now())",
    [userId, `E2E Chu san ${label}`, email, await hash(password), partnerId],
  );
  userIds.push(userId);
  const login = await call("POST", "/auth/staff/login", null, { login: email, password });
  return {
    partnerId,
    userId,
    kind: login.json?.user?.kind,
    token: login.json?.accessToken ?? login.json?.tokens?.accessToken,
  };
}

const minutesNowVn = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts[0].value) * 60 + Number(parts[2].value);
};

const startedAt = new Date(Date.now() - 5000);

async function main() {
  const health = await call("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) {
    console.error(`Backend không phản hồi tại ${process.env.API_URL ?? "http://127.0.0.1:4000"}.`);
    process.exit(2);
  }

  t.section("Chuẩn bị");
  const admin = await createAdmin(db, stamp);
  adminIds.push(admin.id);
  const customer = await registerCustomer(phoneCustomer, "E2E Khach");
  const sample = (
    await db.query(
      "select sport_category_id, province_code, province_name, ward_code, ward_name from courts where deleted_at is null and province_code is not null order by id limit 1",
    )
  ).rows[0];
  let plan = (await db.query("select id from subscription_plans order by id limit 1")).rows[0];
  if (!plan) {
    plan = (
      await db.query(
        "insert into subscription_plans(code,name,created_at,updated_at) values('e2e-plan','E2E Goi',now(),now()) returning id",
      )
    ).rows[0];
    planCreated = plan.id;
  }
  const A = await newPartner("A");
  const B = await newPartner("B");
  const C = await newPartner("C", plan.id);
  t.check(
    "admin, khách và 3 tài khoản đối tác đăng nhập được, loại tài khoản là partner",
    Boolean(admin.token && customer.token && A.token && B.token && C.token) &&
      [A, B, C].every((p) => p.kind === "partner"),
    customer.error ?? `${A.kind}/${B.kind}/${C.kind}`,
  );
  if (!A.token || !B.token || !C.token || !admin.token || !customer.token || !sample) {
    throw new Error("Chuẩn bị thất bại.");
  }

  const courtBody = (name, partnerId) => ({
    name,
    sportCategoryId: Number(sample.sport_category_id),
    partnerId,
    shortDescription: "",
    description: "",
    provinceCode: sample.province_code,
    provinceName: sample.province_name,
    wardCode: sample.ward_code,
    wardName: sample.ward_name,
    address: "E2E dia chi",
    latitude: null,
    longitude: null,
    isActive: true,
    isFeatured: false,
    sortOrder: 0,
    amenityIds: [],
    services: [],
    photos: [],
    units: [
      {
        name: "Sân 1",
        slots: [
          { startMinute: 360, endMinute: 420, price: 100000 },
          { startMinute: 420, endMinute: 480, price: 150000 },
          { startMinute: 480, endMinute: 540, price: 200000 },
        ],
      },
    ],
  });
  const courtA = await call(
    "POST",
    "/admin/courts",
    admin.token,
    courtBody("E2E San A", A.partnerId),
  );
  const courtB = await call(
    "POST",
    "/admin/courts",
    admin.token,
    courtBody("E2E San B", B.partnerId),
  );
  t.check(
    "admin tạo sân tạm cho đối tác A và B",
    courtA.status === 201 && courtB.status === 201,
    show(courtA),
  );
  if (courtA.status !== 201 || courtB.status !== 201) throw new Error("Không tạo được sân tạm.");
  const idA = courtA.json.id;
  const idB = courtB.json.id;
  const unitA = courtA.json.units[0].id;
  const unitB = courtB.json.units[0].id;
  const day = vnDate(45);
  const slotA = (start, end) => ({ unitId: unitA, date: day, startMinute: start, endMinute: end });
  const P = "/partner/portal";

  /* ---------- 1. Phân quyền theo loại tài khoản ---------- */
  t.section("1. Phân quyền theo loại tài khoản");
  for (const [label, token, expected] of [
    ["không đăng nhập", null, 401],
    ["khách", customer.token, 403],
    ["admin", admin.token, 403],
  ]) {
    const r = await call("GET", `${P}/overview`, token);
    t.check(`${label} gọi khu đối tác: HTTP ${expected}`, r.status === expected, show(r));
  }
  const noGuest = await call("POST", `${P}/bookings`, customer.token, {});
  t.check("khách không tạo được đơn tại quầy của đối tác", noGuest.status === 403, show(noGuest));

  /* ---------- 2. Cách ly dữ liệu ---------- */
  t.section("2. Mỗi đối tác chỉ thấy sân của mình");
  const listA = await call("GET", `${P}/courts`, A.token);
  const listB = await call("GET", `${P}/courts`, B.token);
  t.check(
    "A chỉ thấy đúng sân của A, B chỉ thấy sân của B",
    listA.json?.items?.length === 1 &&
      listA.json.items[0].id === idA &&
      listB.json?.items?.length === 1 &&
      listB.json.items[0].id === idB,
    `${show(listA)} | ${show(listB)}`,
  );
  const own = await call("GET", `${P}/courts/${idA}`, A.token);
  t.check(
    "A xem chi tiết sân của mình",
    own.status === 200 && own.json?.units?.length === 1,
    show(own),
  );
  for (const [label, r] of [
    ["xem chi tiết sân của B", await call("GET", `${P}/courts/${idB}`, A.token)],
    ["xem lịch sân của B", await call("GET", `${P}/calendar?courtId=${idB}&date=${day}`, A.token)],
    ["sửa sân của B", await call("PATCH", `${P}/courts/${idB}`, A.token, { name: "E2E Hack" })],
    [
      "xem trước giá đơn ở sân của B",
      await call("POST", `${P}/bookings/preview`, A.token, {
        courtId: idB,
        slots: [{ unitId: unitB, date: day, startMinute: 360, endMinute: 420 }],
        buyer: { name: "E2E Khach", phone: "0912345678" },
      }),
    ],
    [
      "tạo đơn tại quầy ở sân của B",
      await call("POST", `${P}/bookings`, A.token, {
        courtId: idB,
        slots: [{ unitId: unitB, date: day, startMinute: 360, endMinute: 420 }],
        buyer: { name: "E2E Khach", phone: "0912345678" },
      }),
    ],
  ]) {
    t.check(`A ${label}: 404 như không tồn tại`, r.status === 404, show(r));
  }
  const nameB = await db.query("select name from courts where id=$1", [idB]);
  t.check("sân của B không bị A đổi tên", nameB.rows[0].name === "E2E San B");

  /* ---------- 3. Sửa sân ---------- */
  t.section("3. Sửa sân của mình");
  const edit = await call("PATCH", `${P}/courts/${idA}`, A.token, {
    name: "E2E San A doi ten",
    shortDescription: "Mô tả mới",
    partnerId: B.partnerId,
    isFeatured: true,
  });
  t.check("A đổi tên và mô tả sân của mình", edit.status === 200, show(edit));
  const after = (
    await db.query("select name, partner_id, is_featured from courts where id=$1", [idA])
  ).rows[0];
  t.check("tên đã đổi", after.name === "E2E San A doi ten");
  t.check(
    "không tự đổi được chủ sở hữu hay đánh dấu nổi bật (chỉ nền tảng quản)",
    after.partner_id === A.partnerId && after.is_featured === false,
    JSON.stringify(after),
  );
  const price = await call("PATCH", `${P}/courts/${idA}`, A.token, {
    units: [
      {
        id: unitA,
        name: "Sân 1",
        slots: [
          { startMinute: 360, endMinute: 420, price: 100000 },
          { startMinute: 420, endMinute: 480, price: 150000 },
          { startMinute: 480, endMinute: 540, price: 220000 },
        ],
      },
    ],
  });
  const refreshed = await call("GET", `${P}/courts/${idA}`, A.token);
  const prices = refreshed.json?.units?.[0]?.slots?.map((s) => s.price);
  t.check(
    "A đổi giá một khung giờ, id sân chơi được giữ nguyên",
    price.status === 200 && prices?.includes(220000) && refreshed.json.units[0].id === unitA,
    show(price),
  );
  const hide = await call("PATCH", `${P}/courts/${idA}`, A.token, { isActive: false });
  const publicHidden = await call("GET", `/courts/${idA}/availability?date=${day}`);
  t.check(
    "A ẩn sân: khách không đặt được nữa",
    hide.status === 200 && publicHidden.status === 404,
    show(publicHidden),
  );
  await call("PATCH", `${P}/courts/${idA}`, A.token, { isActive: true });
  const bad = await call("PATCH", `${P}/courts/${idA}`, A.token, { name: "x" });
  t.check("tên quá ngắn bị từ chối 4xx", bad.status >= 400 && bad.status < 500, show(bad));

  /* ---------- 4. Đơn tại quầy ---------- */
  t.section("4. Đơn tại quầy");
  const buyer = { name: "E2E Khach Quay", phone: "0912345670" };
  const preview = await call("POST", `${P}/bookings/preview`, A.token, {
    courtId: idA,
    slots: [slotA(360, 420), slotA(420, 480)],
    buyer,
  });
  t.check(
    "xem trước giá: 100000 + 150000 = 250000, chưa lưu gì",
    preview.status === 200 &&
      JSON.stringify(preview.json).includes("250000") &&
      (await db.query("select count(*)::int n from court_bookings where buyer_name like 'E2E %'"))
        .rows[0].n === 0,
    show(preview),
  );
  const created = await call("POST", `${P}/bookings`, A.token, {
    courtId: idA,
    slots: [slotA(360, 420), slotA(420, 480)],
    buyer,
    status: "confirmed",
    paidAmount: 250000,
    paymentMethod: "cash",
    // các trường chỉ admin được dùng: phải bị bỏ qua
    totalAmount: 1,
    adjustments: [{ label: "E2E giam", amount: -249999 }],
    depositAmount: 123,
    corporateAccountId: 1,
    coachId: 1,
  });
  t.check("A tạo đơn tại quầy cho khách đến trực tiếp", created.status === 201, show(created));
  const bookingId = created.json?.id;
  const row = (
    await db.query(
      "select status, total_amount, paid_amount, corporate_account_id, (select count(*)::int from court_booking_coaches where booking_id = court_bookings.id) as coaches from court_bookings where id=$1",
      [bookingId],
    )
  ).rows[0];
  t.check(
    "tổng 250000, đã thu 250000, đơn xác nhận; trường chỉ dành cho admin bị bỏ qua",
    row &&
      row.status === "confirmed" &&
      Number(row.total_amount) === 250000 &&
      Number(row.paid_amount) === 250000 &&
      !row.corporate_account_id &&
      row.coaches === 0,
    JSON.stringify(row),
  );
  const again = await call("POST", `${P}/bookings`, A.token, {
    courtId: idA,
    slots: [slotA(360, 420)],
    buyer,
  });
  t.check("đặt trùng khung giờ đã có đơn: 409", again.status === 409, show(again));
  const taken = await call("GET", `/courts/${idA}/availability?date=${day}`);
  const cell = taken.json?.units?.[0]?.cells?.find((c) => c.start === 360);
  t.check("khách thấy khung giờ đó đã kín", cell && cell.state !== "free", JSON.stringify(cell));
  const wrongUnit = await call("POST", `${P}/bookings`, A.token, {
    courtId: idA,
    slots: [{ unitId: unitB, date: day, startMinute: 480, endMinute: 540 }],
    buyer,
  });
  t.check(
    "dùng sân chơi của đối tác khác trong đơn của mình bị từ chối",
    wrongUnit.status >= 400 && wrongUnit.status < 500,
    show(wrongUnit),
  );

  /* ---------- 5. Danh sách, lịch, tổng quan ---------- */
  t.section("5. Danh sách, lịch và tổng quan");
  const bookingsA = await call("GET", `${P}/bookings?limit=50`, A.token);
  const bookingsB = await call("GET", `${P}/bookings?limit=50`, B.token);
  t.check(
    "A thấy đơn của mình, B không thấy",
    bookingsA.json?.items?.some((b) => b.id === bookingId) &&
      !bookingsB.json?.items?.some((b) => b.id === bookingId),
    show(bookingsA),
  );
  const filtered = await call("GET", `${P}/bookings?status=cancelled&courtId=${idA}`, A.token);
  t.check("lọc theo trạng thái đã huỷ: không có đơn", filtered.json?.total === 0, show(filtered));
  const foreignFilter = await call("GET", `${P}/bookings?courtId=${idB}`, A.token);
  t.check(
    "lọc theo sân của đối tác khác: rỗng",
    foreignFilter.json?.total === 0,
    show(foreignFilter),
  );
  const dto = JSON.stringify(bookingsA.json?.items?.[0] ?? {});
  t.check(
    "dữ liệu đơn không lộ ghi chú nội bộ hay lịch sử giao dịch",
    !/adminNote|admin_note|payments|receipt/i.test(dto),
    dto.slice(0, 200),
  );
  const calendar = await call("GET", `${P}/calendar?courtId=${idA}&date=${day}`, A.token);
  t.check(
    "lịch ngày có tên khách ở ô đã đặt",
    calendar.json?.bookings?.some((b) => b.buyerName === buyer.name && b.startMinute === 360),
    show(calendar),
  );
  const overview = await call("GET", `${P}/overview`, A.token);
  t.check(
    "tổng quan: 1 sân, số đơn tháng này đếm đúng, doanh thu không vượt 250000",
    overview.status === 200 && overview.json.courtCount === 1 && overview.json.monthBookings >= 1,
    show(overview),
  );
  const overviewB = await call("GET", `${P}/overview`, B.token);
  t.check(
    "tổng quan của B không có số của A",
    overviewB.json?.monthBookings === 0 && overviewB.json?.monthRevenue === 0,
    show(overviewB),
  );

  /* ---------- 6. Nhận và trả sân ---------- */
  t.section("6. Nhận và trả sân");
  const far = await call("POST", `${P}/bookings/${bookingId}/check-in`, A.token);
  t.check(
    "nhận sân ngoài cửa sổ giờ chơi bị từ chối (đối tác không có quyền ép)",
    far.status >= 400 && far.status < 500,
    show(far),
  );
  const foreignIn = await call("POST", `${P}/bookings/${bookingId}/check-in`, B.token);
  t.check("đối tác khác nhận sân đơn của A: 404", foreignIn.status === 404, show(foreignIn));
  const foreignOut = await call("POST", `${P}/bookings/${bookingId}/check-out`, B.token);
  t.check("đối tác khác trả sân đơn của A: 404", foreignOut.status === 404, show(foreignOut));
  // đưa khung giờ về hôm nay, đang diễn ra, để thử nhận sân trong giờ
  const now = minutesNowVn();
  const start = Math.max(0, now - 5);
  await db.query(
    "update court_booking_slots set slot_date=$2::date, start_minute=$3, end_minute=$4 where booking_id=$1 and status='active' and start_minute=360",
    [bookingId, vnDate(0), start, Math.min(1439, start + 60)],
  );
  const checkIn = await call("POST", `${P}/bookings/${bookingId}/check-in`, A.token);
  t.check("nhận sân trong giờ chơi: 200", checkIn.status === 200, show(checkIn));
  const twice = await call("POST", `${P}/bookings/${bookingId}/check-in`, A.token);
  t.check("nhận sân lần hai bị từ chối", twice.status >= 400 && twice.status < 500, show(twice));
  const checkOut = await call("POST", `${P}/bookings/${bookingId}/check-out`, A.token);
  t.check("trả sân: 200", checkOut.status === 200, show(checkOut));
  const done = (await db.query("select status from court_bookings where id=$1", [bookingId]))
    .rows[0];
  t.check("đơn chuyển sang hoàn thành", done.status === "completed", JSON.stringify(done));
  const todayOverview = await call("GET", `${P}/overview`, A.token);
  t.check(
    "tổng quan hôm nay có đơn vừa trả sân",
    todayOverview.json?.today?.some((b) => b.id === bookingId && b.checkedOutAt),
    show(todayOverview),
  );

  /* ---------- 6a2. Đối tác tự quản mã giảm giá và khuyến mãi của sân mình ---------- */
  t.section("6a2. Đối tác dùng API quản lý mã giảm giá, chỉ trong các sân của mình");
  const coupon = (suffix, extra) => ({
    code: `E2E${stamp}${suffix}`,
    name: `E2E ma ${suffix}`,
    type: "percentage",
    value: 5,
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
    ...extra,
  });
  const ownCoupon = await call(
    "POST",
    "/admin/court-coupons",
    A.token,
    coupon("A", { applyType: "specific_court", courtId: idA }),
  );
  t.check("đối tác A tạo mã cho sân của mình: 201", ownCoupon.status === 201, show(ownCoupon));
  const foreignCoupon = await call(
    "POST",
    "/admin/court-coupons",
    A.token,
    coupon("X", { applyType: "specific_court", courtId: idB }),
  );
  t.check("đối tác A tạo mã cho sân của B: 403", foreignCoupon.status === 403, show(foreignCoupon));
  const allCoupon = await call(
    "POST",
    "/admin/court-coupons",
    A.token,
    coupon("Y", { applyType: "all_courts" }),
  );
  t.check("đối tác không tạo được mã áp mọi sân (403)", allCoupon.status === 403, show(allCoupon));
  const bCoupon = await call(
    "POST",
    "/admin/court-coupons",
    B.token,
    coupon("B", { applyType: "specific_court", courtId: idB }),
  );
  const couponListA = await call("GET", "/admin/court-coupons", A.token);
  const couponCodesA = (couponListA.json?.items ?? []).map((item) => item.code);
  t.check(
    "danh sách của A có mã của A, không có mã của B",
    couponListA.status === 200 &&
      couponCodesA.includes(`E2E${stamp}A`) &&
      !couponCodesA.includes(`E2E${stamp}B`),
    show(couponListA),
  );
  const readForeign = await call("GET", `/admin/court-coupons/${bCoupon.json?.id}`, A.token);
  const editForeign = await call("PATCH", `/admin/court-coupons/${bCoupon.json?.id}`, A.token, {
    ...coupon("B", { applyType: "specific_court", courtId: idA }),
  });
  const delForeign = await call("DELETE", `/admin/court-coupons/${bCoupon.json?.id}`, A.token);
  t.check(
    "A không xem, sửa, xoá được mã của B (403)",
    readForeign.status === 403 && editForeign.status === 403 && delForeign.status === 403,
    `${readForeign.status}/${editForeign.status}/${delForeign.status}`,
  );
  const courtsOfA = await call("GET", "/admin/courts?limit=100", A.token);
  const ownCourts = courtsOfA.json?.items ?? [];
  t.check(
    "danh sách sân của A chỉ có sân của A",
    courtsOfA.status === 200 &&
      ownCourts.length > 0 &&
      ownCourts.every((item) => item.partner?.id === A.partnerId),
    show(courtsOfA).slice(0, 300),
  );
  const promoList = await call("GET", "/admin/court-promotions", A.token);
  t.check("đối tác xem được danh sách khuyến mãi (200)", promoList.status === 200, show(promoList));
  const closed = await Promise.all([
    call("GET", "/admin/court-invoices", A.token),
    call("GET", "/admin/customers", A.token),
    call("GET", "/admin/court-corporate", A.token),
    call("POST", "/admin/courts", A.token, courtBody("E2E San Z", A.partnerId)),
  ]);
  t.check(
    "API admin khác vẫn đóng với đối tác (403)",
    closed.every((r) => r.status === 403),
    closed.map((r) => r.status).join("/"),
  );
  const myPerms = await call("GET", "/admin/me/permissions", A.token);
  t.check(
    "quyền của đối tác gồm mã giảm giá, đơn đặt sân; không gồm hoá đơn",
    myPerms.status === 200 &&
      myPerms.json?.permissions?.includes("view_any_court_coupons") &&
      myPerms.json?.permissions?.includes("view_any_court_bookings") &&
      !myPerms.json?.permissions?.includes("view_any_court_invoices"),
    show(myPerms),
  );
  const lockedC = await call("GET", "/admin/court-coupons", C.token);
  t.check("gói hết hạn thì bị khoá (402)", lockedC.status === 402, show(lockedC));

  /* ---------- 6a3. Đối tác tự quản camera của sân mình ---------- */
  t.section("6a3. Đối tác quản camera, chỉ trong các sân của mình");
  const cam = (courtId, suffix) => ({
    courtId,
    name: `E2E Camera ${suffix}`,
    streamKey: `e2e-${stamp}-${suffix}`,
    isActive: true,
    alertEnabled: false,
  });
  const camA = await call("POST", "/admin/cameras", A.token, cam(idA, "A"));
  t.check("đối tác A thêm camera cho sân của mình: 201", camA.status === 201, show(camA));
  const camForeign = await call("POST", "/admin/cameras", A.token, cam(idB, "X"));
  t.check("A thêm camera cho sân của B: 403", camForeign.status === 403, show(camForeign));
  const camB = await call("POST", "/admin/cameras", B.token, cam(idB, "B"));
  const camList = await call("GET", "/admin/cameras", A.token);
  const camNames = (camList.json?.items ?? []).map((item) => item.name);
  t.check(
    "danh sách camera của A chỉ có camera của A",
    camList.status === 200 &&
      camNames.includes("E2E Camera A") &&
      !camNames.includes("E2E Camera B"),
    show(camList),
  );
  const camEditForeign = await call(
    "PUT",
    `/admin/cameras/${camB.json?.id}`,
    A.token,
    cam(idA, "B"),
  );
  const camLiveForeign = await call("GET", `/admin/cameras/${camB.json?.id}/live`, A.token);
  const camDelForeign = await call("DELETE", `/admin/cameras/${camB.json?.id}`, A.token);
  t.check(
    "A không sửa, xem trực tiếp, xoá được camera của B (403)",
    camEditForeign.status === 403 && camLiveForeign.status === 403 && camDelForeign.status === 403,
    `${camEditForeign.status}/${camLiveForeign.status}/${camDelForeign.status}`,
  );
  const camClosed = await Promise.all([
    call("GET", "/admin/camera-settings", A.token),
    call("GET", "/admin/camera-alerts", A.token),
  ]);
  t.check(
    "cấu hình Frigate và cảnh báo vẫn đóng với đối tác (403)",
    camClosed.every((r) => r.status === 403),
    camClosed.map((r) => r.status).join("/"),
  );

  /* ---------- 6a4. Đối tác tự quản bảng giá nâng cao của mình ---------- */
  t.section("6a4. Đối tác quản bảng giá nâng cao, chỉ trong các sân của mình");
  const board = (suffix, extra) => ({
    name: `E2E Bang gia ${suffix}`,
    scope: "courts",
    courtIds: [],
    unitIds: [],
    isActive: false,
    priority: 5,
    type: "percentage",
    value: 10,
    ...extra,
  });
  const boardA = await call(
    "POST",
    "/admin/court-price-boards",
    A.token,
    board("A", { courtIds: [idA] }),
  );
  t.check("A tạo bảng giá cho sân của mình: 201", boardA.status === 201, show(boardA));
  const boardUnitA = await call(
    "POST",
    "/admin/court-price-boards",
    A.token,
    board("UA", { scope: "units", unitIds: [unitA] }),
  );
  const boardPartnerA = await call(
    "POST",
    "/admin/court-price-boards",
    A.token,
    board("PA", { scope: "partner", partnerId: A.partnerId }),
  );
  t.check(
    "A tạo bảng giá theo sân chơi và theo đối tác của mình: 201",
    boardUnitA.status === 201 && boardPartnerA.status === 201,
    `${boardUnitA.status}/${boardPartnerA.status}`,
  );
  const foreignBoards = await Promise.all([
    call("POST", "/admin/court-price-boards", A.token, board("X1", { courtIds: [idB] })),
    call(
      "POST",
      "/admin/court-price-boards",
      A.token,
      board("X2", { scope: "units", unitIds: [unitB] }),
    ),
    call(
      "POST",
      "/admin/court-price-boards",
      A.token,
      board("X3", { scope: "partner", partnerId: B.partnerId }),
    ),
    call("POST", "/admin/court-price-boards", A.token, board("X4", { courtIds: [idA, idB] })),
  ]);
  t.check(
    "A không tạo được bảng giá nhắm vào sân, sân chơi, đối tác của B (403)",
    foreignBoards.every((r) => r.status === 403),
    foreignBoards.map((r) => r.status).join("/"),
  );
  const boardB = await call(
    "POST",
    "/admin/court-price-boards",
    B.token,
    board("B", { courtIds: [idB] }),
  );
  const boardListA = await call("GET", "/admin/court-price-boards?limit=100", A.token);
  const boardNames = (boardListA.json?.items ?? []).map((item) => item.name);
  t.check(
    "danh sách của A có bảng của A, không có bảng của B",
    boardListA.status === 200 &&
      boardNames.includes("E2E Bang gia A") &&
      !boardNames.includes("E2E Bang gia B"),
    show(boardListA).slice(0, 300),
  );
  const bId = boardB.json?.id;
  const boardForeign = await Promise.all([
    call("GET", `/admin/court-price-boards/${bId}`, A.token),
    call("PATCH", `/admin/court-price-boards/${bId}`, A.token, board("B", { courtIds: [idA] })),
    call("POST", `/admin/court-price-boards/${bId}/duplicate`, A.token),
    call("DELETE", `/admin/court-price-boards/${bId}`, A.token),
  ]);
  t.check(
    "A không xem, sửa, nhân bản, xoá được bảng giá của B (404)",
    boardForeign.every((r) => r.status === 404),
    boardForeign.map((r) => r.status).join("/"),
  );
  const previewForeign = await call("POST", "/admin/court-price-boards/preview", A.token, {
    spec: board("P", { courtIds: [idB] }),
  });
  t.check(
    "xem trước bảng giá cho sân của B: 403",
    previewForeign.status === 403,
    show(previewForeign),
  );
  const fromTemplate = await call("POST", "/admin/court-price-boards/from-template/1", A.token, {});
  t.check("tạo từ mẫu giá vẫn chỉ admin (403)", fromTemplate.status === 403, show(fromTemplate));
  const partnersOfA = await call("GET", "/admin/partners", A.token);
  t.check(
    "danh sách đối tác của A chỉ có chính A",
    partnersOfA.status === 200 &&
      partnersOfA.json?.length === 1 &&
      partnersOfA.json[0].id === A.partnerId,
    show(partnersOfA),
  );
  const courtOfB = await call("GET", `/admin/courts/${idB}`, A.token);
  const courtOfA = await call("GET", `/admin/courts/${idA}`, A.token);
  t.check(
    "chi tiết sân: sân của A 200, sân của B 403",
    courtOfA.status === 200 && courtOfB.status === 403,
    `${courtOfA.status}/${courtOfB.status}`,
  );

  /* ---------- 6a5. Đối tác xem nhật ký thao tác của chính mình ---------- */
  t.section("6a5. Đối tác chỉ xem nhật ký thao tác của đối tác mình");
  await sleep(1500);
  const logsA = await call("GET", "/admin/audit-logs?limit=100", A.token);
  const logsB = await call("GET", "/admin/audit-logs?limit=100", B.token);
  const itemsA = logsA.json?.items ?? [];
  const itemsB = logsB.json?.items ?? [];
  t.check(
    "nhật ký của A có thao tác của A và toàn bộ là của A",
    logsA.status === 200 && itemsA.length > 0 && itemsA.every((item) => item.userId === A.userId),
    show(logsA).slice(0, 300),
  );
  t.check(
    "nhật ký của B không lẫn thao tác của A",
    logsB.status === 200 && itemsB.every((item) => item.userId === B.userId),
    show(logsB).slice(0, 300),
  );

  /* ---------- 6a6. Đối tác tự quản kho riêng ---------- */
  t.section("6a6. Đối tác quản kho riêng: vật tư, phiếu nhập, xuất, kiểm kê");
  const whUnit = await call("POST", "/admin/warehouse-units", admin.token, {
    name: `E2E don vi kho ${stamp}`,
  });
  const itemBody = (name, sku) => ({
    name,
    sku,
    unitId: whUnit.json?.id,
    quantity: 5,
    quantityInUse: 0,
    minQuantity: 0,
    unitPrice: 10000,
  });
  const whA = await call(
    "POST",
    "/admin/warehouse-items",
    A.token,
    itemBody("E2E Vat tu A", `SKU${stamp}`),
  );
  const whB = await call(
    "POST",
    "/admin/warehouse-items",
    B.token,
    itemBody("E2E Vat tu B", `SKU${stamp}`),
  );
  t.check(
    "A và B cùng dùng một mã SKU cho vật tư của mình: 201 cả hai",
    whA.status === 201 && whB.status === 201,
    `${show(whA)} | ${show(whB)}`,
  );
  const whDup = await call(
    "POST",
    "/admin/warehouse-items",
    A.token,
    itemBody("E2E Vat tu A2", `SKU${stamp}`),
  );
  t.check("A trùng SKU trong kho của mình: 409", whDup.status === 409, show(whDup));
  const whListA = await call("GET", "/admin/warehouse-items", A.token);
  const whNames = (whListA.json ?? []).map((item) => item.name);
  t.check(
    "danh sách vật tư của A chỉ có vật tư của A",
    whListA.status === 200 && whNames.includes("E2E Vat tu A") && !whNames.includes("E2E Vat tu B"),
    show(whListA).slice(0, 300),
  );
  const bItem = whB.json?.id;
  const whForeign = await Promise.all([
    call("GET", `/admin/warehouse-items/${bItem}`, A.token),
    call(
      "PUT",
      `/admin/warehouse-items/${bItem}`,
      A.token,
      itemBody("E2E Vat tu B", `SKU${stamp}x`),
    ),
    call("GET", `/admin/warehouse-items/${bItem}/movements`, A.token),
    call("GET", `/admin/warehouse-items/${bItem}/qr`, A.token),
    call("DELETE", `/admin/warehouse-items/${bItem}`, A.token),
  ]);
  t.check(
    "A không xem, sửa, xem lịch sử, QR, xoá được vật tư của B (404)",
    whForeign.every((r) => r.status === 404),
    whForeign.map((r) => r.status).join("/"),
  );
  const inA = await call("POST", "/admin/warehouse-stock-ins", A.token, {
    items: [{ itemId: whA.json?.id, quantity: 3, unitPrice: 10000 }],
  });
  const afterIn = await call("GET", `/admin/warehouse-items/${whA.json?.id}`, A.token);
  t.check(
    "A lập phiếu nhập cho vật tư của mình: 201, tồn tăng 5 lên 8",
    inA.status === 201 && afterIn.json?.quantity === 8,
    `${show(inA).slice(0, 200)} | ${afterIn.json?.quantity}`,
  );
  const inForeignItem = await call("POST", "/admin/warehouse-stock-ins", A.token, {
    items: [{ itemId: bItem, quantity: 1, unitPrice: 1 }],
  });
  t.check("A nhập kho bằng vật tư của B: 400", inForeignItem.status === 400, show(inForeignItem));
  const outA = await call("POST", "/admin/warehouse-stock-outs", A.token, {
    items: [{ itemId: whA.json?.id, quantity: 2, reason: "damaged" }],
  });
  const checkA = await call("POST", "/admin/warehouse-stock-checks", A.token, {
    items: [{ itemId: whA.json?.id, actualQuantity: 6 }],
  });
  t.check(
    "A lập phiếu xuất và phiếu kiểm kê: 201",
    outA.status === 201 && checkA.status === 201,
    `${show(outA).slice(0, 200)} | ${show(checkA).slice(0, 200)}`,
  );
  const docsB = await Promise.all([
    call("GET", `/admin/warehouse-stock-ins/${inA.json?.id}`, B.token),
    call("GET", `/admin/warehouse-stock-outs/${outA.json?.id}`, B.token),
    call("GET", `/admin/warehouse-stock-checks/${checkA.json?.id}`, B.token),
    call("DELETE", `/admin/warehouse-stock-ins/${inA.json?.id}`, B.token),
  ]);
  t.check(
    "B không xem, xoá được phiếu của A (404)",
    docsB.every((r) => r.status === 404),
    docsB.map((r) => r.status).join("/"),
  );
  const docsListB = await Promise.all([
    call("GET", "/admin/warehouse-stock-ins", B.token),
    call("GET", "/admin/warehouse-stock-outs", B.token),
    call("GET", "/admin/warehouse-stock-checks", B.token),
  ]);
  t.check(
    "danh sách phiếu của B không có phiếu của A",
    docsListB.every((r) => r.status === 200 && (r.json ?? []).length === 0),
    docsListB.map((r) => `${r.status}:${(r.json ?? []).length}`).join("/"),
  );
  const whSummary = await call("GET", "/admin/warehouse-summary", A.token);
  t.check(
    "tổng quan kho của A chỉ tính vật tư của A",
    whSummary.json?.itemCount === 1,
    show(whSummary),
  );
  const whOptions = await call("GET", "/admin/warehouse-options", A.token);
  t.check(
    "ô chọn của A không có chi nhánh và nhân viên chung",
    whOptions.status === 200 &&
      whOptions.json?.branches?.length === 0 &&
      whOptions.json?.employees?.length === 0 &&
      whOptions.json?.units?.length > 0,
    show(whOptions).slice(0, 200),
  );
  const whClosed = await Promise.all([
    call("POST", "/admin/warehouse-units", A.token, { name: "E2E khong duoc" }),
    call("GET", "/admin/warehouse-rentals", A.token),
  ]);
  t.check(
    "tạo đơn vị tính và xem lượt thuê vẫn chỉ admin (403)",
    whClosed.every((r) => r.status === 403),
    whClosed.map((r) => r.status).join("/"),
  );

  /* ---------- 6a7. Chủ đối tác tạo vai trò và nhân viên riêng ---------- */
  t.section("6a7. Vai trò và nhân viên của đối tác: cách ly, nhân viên bị kiểm quyền");
  const roleOwn = await call("POST", "/admin/roles", A.token, {
    name: `e2e-letan-${stamp}`,
    permissions: ["view_any_court_coupons", "view_court_coupons"],
  });
  t.check("chủ A tạo vai trò cho nhân viên: 201", roleOwn.status === 201, show(roleOwn));
  const roleBad = await call("POST", "/admin/roles", A.token, {
    name: `e2e-sai-${stamp}`,
    permissions: ["view_any_roles"],
  });
  const roleBad2 = await call("POST", "/admin/roles", A.token, {
    name: `e2e-sai2-${stamp}`,
    permissions: ["view_any_court_invoices"],
  });
  t.check(
    "vai trò của đối tác không tick được quyền vai trò, nhân viên, hoá đơn (400)",
    roleBad.status === 400 && roleBad2.status === 400,
    `${roleBad.status}/${roleBad2.status}`,
  );
  const rolesA = await call("GET", "/admin/roles", A.token);
  const rolesB = await call("GET", "/admin/roles", B.token);
  const rolesAdmin = await call("GET", "/admin/roles", admin.token);
  t.check(
    "vai trò chỉ hiện đúng phía: A thấy của A (tên không tiền tố), B không thấy, admin không thấy",
    (rolesA.json ?? []).some((r) => r.name === `e2e-letan-${stamp}`) &&
      (rolesB.json ?? []).length === 0 &&
      !(rolesAdmin.json ?? []).some((r) => String(r.name).includes("e2e-letan")),
    `${show(rolesA).slice(0, 150)} | ${show(rolesB).slice(0, 80)}`,
  );
  const crossRole = await call("PUT", `/admin/roles/${roleOwn.json?.id}`, B.token, {
    name: "chiem",
    permissions: [],
  });
  const crossDel = await call("DELETE", `/admin/roles/${roleOwn.json?.id}`, B.token);
  t.check(
    "B không sửa, xoá được vai trò của A (404)",
    crossRole.status === 404 && crossDel.status === 404,
    `${crossRole.status}/${crossDel.status}`,
  );
  const staffEmail = `e2e-staff-${stamp}@datgio.test`;
  const staffPass = "E2e-pass-12345";
  const noRole = await call("POST", "/admin/staff-users", A.token, {
    fullName: "E2E Nhan vien A",
    email: staffEmail,
    password: staffPass,
    roles: [],
  });
  const adminRoleForStaff = await call("POST", "/admin/staff-users", A.token, {
    fullName: "E2E Nhan vien A",
    email: staffEmail,
    password: staffPass,
    roles: ["super_admin"],
  });
  t.check(
    "nhân viên đối tác phải có vai trò của đối tác (400)",
    noRole.status === 400 && adminRoleForStaff.status === 400,
    `${noRole.status}/${adminRoleForStaff.status}`,
  );
  const staffA = await call("POST", "/admin/staff-users", A.token, {
    fullName: "E2E Nhan vien A",
    email: staffEmail,
    password: staffPass,
    roles: [`e2e-letan-${stamp}`],
  });
  t.check("chủ A tạo nhân viên có vai trò: 201", staffA.status === 201, show(staffA));
  const staffLoginRes = await call("POST", "/auth/staff/login", null, {
    login: staffEmail,
    password: staffPass,
  });
  const staffTok = staffLoginRes.json?.accessToken ?? staffLoginRes.json?.tokens?.accessToken;
  t.check(
    "nhân viên đăng nhập được, loại tài khoản partner",
    Boolean(staffTok) && staffLoginRes.json?.user?.kind === "partner",
    show(staffLoginRes).slice(0, 200),
  );
  const staffView = await call("GET", "/admin/court-coupons", staffTok);
  const staffOpen = await call("GET", `/admin/court-coupons/${ownCoupon.json?.id}`, staffTok);
  const staffCreate = await call(
    "POST",
    "/admin/court-coupons",
    staffTok,
    coupon("S", { applyType: "specific_court", courtId: idA }),
  );
  t.check(
    "nhân viên xem danh sách và chi tiết mã (200), không tạo được vì thiếu quyền (403)",
    staffView.status === 200 && staffOpen.status === 200 && staffCreate.status === 403,
    `${staffView.status}/${staffOpen.status}/${staffCreate.status}`,
  );
  const staffClosed = await Promise.all([
    call("GET", "/admin/cameras", staffTok),
    call("GET", "/admin/roles", staffTok),
    call("GET", "/admin/staff-users", staffTok),
    call("POST", "/admin/staff-users", staffTok, {
      fullName: "x",
      email: `e2e-x-${stamp}@datgio.test`,
      password: staffPass,
      roles: [`e2e-letan-${stamp}`],
    }),
    call("PATCH", `/partner/portal/courts/${idA}`, staffTok, {}),
    call("GET", "/partner/subscription", staffTok),
  ]);
  t.check(
    "nhân viên không vào được camera, vai trò, nhân viên, sửa sân, gói dịch vụ (403)",
    staffClosed.every((r) => r.status === 403),
    staffClosed.map((r) => r.status).join("/"),
  );
  const staffPortal = await call("GET", `${P}/overview`, staffTok);
  t.check(
    "nhân viên không có quyền cổng đặt sân thì không vào được cổng (403)",
    staffPortal.status === 403,
    show(staffPortal),
  );
  const portalRole = await call("POST", "/admin/roles", A.token, {
    name: `e2e-cong-${stamp}`,
    permissions: ["view_any_partner_portal", "create_partner_portal"],
  });
  const portalEmail = `e2e-staff-cong-${stamp}@datgio.test`;
  const portalStaff = await call("POST", "/admin/staff-users", A.token, {
    fullName: "E2E Nhan vien cong",
    email: portalEmail,
    password: staffPass,
    roles: [`e2e-cong-${stamp}`],
  });
  const courtA2 = await call(
    "POST",
    "/admin/courts",
    admin.token,
    courtBody("E2E San A2", A.partnerId),
  );
  const idA2 = courtA2.json?.id;
  const scopeA = await call("PUT", `/admin/staff-users/${portalStaff.json?.id}/scope`, A.token, {
    courtIds: [idA],
    onlyOwnBookings: false,
  });
  const portalLogin = await call("POST", "/auth/staff/login", null, {
    login: portalEmail,
    password: staffPass,
  });
  const portalTok = portalLogin.json?.accessToken ?? portalLogin.json?.tokens?.accessToken;
  t.check(
    "chuẩn bị: vai trò cổng, nhân viên giới hạn sân A, sân thứ hai của A",
    portalRole.status === 201 &&
      portalStaff.status === 201 &&
      courtA2.status === 201 &&
      scopeA.status === 200 &&
      Boolean(portalTok),
    `${portalRole.status}/${portalStaff.status}/${courtA2.status}/${scopeA.status}`,
  );
  const ownerCourts = await call("GET", `${P}/courts`, A.token);
  const scopedCourts = await call("GET", `${P}/courts`, portalTok);
  t.check(
    "chủ thấy cả hai sân; nhân viên giới hạn chỉ thấy sân được gán",
    (ownerCourts.json?.items ?? []).length === 2 &&
      (scopedCourts.json?.items ?? []).length === 1 &&
      scopedCourts.json.items[0].id === idA,
    `${(ownerCourts.json?.items ?? []).length}/${show(scopedCourts).slice(0, 200)}`,
  );
  const scopedOther = await Promise.all([
    call("GET", `${P}/courts/${idA2}`, portalTok),
    call("GET", `${P}/calendar?courtId=${idA2}&date=${vnDate(1)}`, portalTok),
    call("POST", `${P}/bookings/preview`, portalTok, {
      courtId: idA2,
      slots: [
        { unitId: courtA2.json?.units?.[0]?.id, date: day, startMinute: 360, endMinute: 420 },
      ],
      buyer: { name: "E2E Khach", phone: "0912345678" },
    }),
  ]);
  t.check(
    "nhân viên không xem, xem lịch, tạo đơn ở sân ngoài phạm vi (403 hoặc 404)",
    scopedOther.every((r) => r.status === 403 || r.status === 404),
    scopedOther.map((r) => r.status).join("/"),
  );
  const scopedOverview = await call("GET", `${P}/overview`, portalTok);
  t.check(
    "nhân viên có quyền cổng xem tổng quan chỉ trong phạm vi sân (courtCount = 1)",
    scopedOverview.status === 200 && scopedOverview.json?.courtCount === 1,
    show(scopedOverview).slice(0, 200),
  );
  const portalWrite = await call("PATCH", `/partner/portal/courts/${idA}`, portalTok, {});
  t.check(
    "nhân viên không sửa được sân qua cổng (403)",
    portalWrite.status === 403,
    show(portalWrite),
  );
  if (idA2) await call("DELETE", `/admin/courts/${idA2}`, admin.token);

  const staffPerms = await call("GET", "/admin/me/permissions", staffTok);
  t.check(
    "quyền của nhân viên chỉ gồm phần vai trò cho phép",
    staffPerms.json?.permissions?.includes("view_any_court_coupons") &&
      !staffPerms.json?.permissions?.includes("create_court_coupons") &&
      !staffPerms.json?.permissions?.includes("view_any_roles"),
    show(staffPerms),
  );
  const staffListA = await call("GET", "/admin/staff-users", A.token);
  const staffListB = await call("GET", "/admin/staff-users", B.token);
  const staffListAdmin = await call("GET", "/admin/staff-users", admin.token);
  t.check(
    "danh sách nhân viên: A thấy nhân viên của A (không thấy chủ), B và admin không thấy",
    (staffListA.json ?? []).length === 2 &&
      (staffListA.json ?? []).some((u) => u.email === staffEmail) &&
      (staffListB.json ?? []).length === 0 &&
      !(staffListAdmin.json ?? []).some((u) => u.email === staffEmail),
    `${(staffListA.json ?? []).length}/${(staffListB.json ?? []).length}`,
  );
  const sid = staffA.json?.id;
  const crossStaff = await Promise.all([
    call("PUT", `/admin/staff-users/${sid}/suspended`, B.token, { suspended: true }),
    call("PUT", `/admin/staff-users/${sid}/roles`, B.token, { roles: [`e2e-letan-${stamp}`] }),
    call("DELETE", `/admin/staff-users/${sid}`, B.token),
    call("GET", `/admin/staff-users/${sid}/scope`, B.token),
  ]);
  t.check(
    "B không ngưng, đổi vai trò, xoá, xem phạm vi nhân viên của A (404)",
    crossStaff.every((r) => r.status === 404),
    crossStaff.map((r) => r.status).join("/"),
  );
  const ownerTouch = await Promise.all([
    call("PUT", `/admin/staff-users/${A.userId}/suspended`, A.token, { suspended: true }),
    call("PUT", `/admin/staff-users/${sid}/roles`, A.token, { roles: [] }),
  ]);
  t.check(
    "chủ không thao tác lên chính mình (409/404) và không bỏ trống vai trò nhân viên (400)",
    [404, 409].includes(ownerTouch[0].status) && ownerTouch[1].status === 400,
    ownerTouch.map((r) => r.status).join("/"),
  );
  const scopeForeign = await call("PUT", `/admin/staff-users/${sid}/scope`, A.token, {
    courtIds: [idB],
    onlyOwnBookings: false,
  });
  const scopeOwn = await call("PUT", `/admin/staff-users/${sid}/scope`, A.token, {
    courtIds: [idA],
    onlyOwnBookings: false,
  });
  t.check(
    "chủ A chỉ gán được sân của A cho nhân viên (sân của B bị 400)",
    scopeForeign.status === 400 && scopeOwn.status === 200,
    `${scopeForeign.status}/${scopeOwn.status}`,
  );
  const suspend = await call("PUT", `/admin/staff-users/${sid}/suspended`, A.token, {
    suspended: true,
  });
  const relogin = await call("POST", "/auth/staff/login", null, {
    login: staffEmail,
    password: staffPass,
  });
  t.check(
    "chủ tạm ngưng nhân viên thì nhân viên không đăng nhập được",
    suspend.status === 200 && relogin.status >= 400,
    `${suspend.status}/${relogin.status}`,
  );

  /* ---------- 6b. Cách thu tiền của đối tác ---------- */
  t.section("6b. Cách thu tiền và hạn giữ chỗ");
  await sleep(61_000);
  await db.query("update partners set verification_status='approved' where id=any($1)", [
    [A.partnerId, B.partnerId],
  ]);
  const guestBuyer = { name: "E2E Khach Le", phone: `0919${stamp}` };
  const guestSlot = (start, end, date = day) => ({
    unitId: unitA,
    date,
    startMinute: start,
    endMinute: end,
  });
  const noMethod = await call("POST", "/guest/court-bookings", null, {
    courtId: idB,
    slots: [{ unitId: unitB, date: day, startMinute: 480, endMinute: 540 }],
    buyer: guestBuyer,
  });
  t.check(
    "sân chưa có tài khoản nhận tiền hay PayOS: không nhận đặt online (422)",
    noMethod.status === 422,
    show(noMethod),
  );
  await db.query(
    "insert into partner_sepay_accounts(partner_id,bank_code,bank_bin,account_number,account_holder,is_active,created_at,updated_at) values($1,'MB','970422',$2,'E2E CHU SAN A',true,now(),now())",
    [A.partnerId, `E2E${stamp}`],
  );
  const minutesOf = async (code) =>
    Number(
      (
        await db.query(
          "select round(extract(epoch from (expires_at - created_at)) / 60) m from court_bookings where code=$1",
          [code],
        )
      ).rows[0].m,
    );
  const guestBook = async (start, end, date = day) => {
    await relax(db);
    const created = await call("POST", "/guest/court-bookings", null, {
      courtId: idA,
      slots: [guestSlot(start, end, date)],
      buyer: guestBuyer,
    });
    const info = await call(
      "GET",
      `/guest/court-bookings/${created.json?.code}/transfer?phone=${guestBuyer.phone}`,
    );
    return { created, info, minutes: created.json?.code ? await minutesOf(created.json.code) : 0 };
  };
  // chưa chọn cách thu: có tài khoản ngân hàng thì chuyển khoản
  const unset = await guestBook(480, 540);
  t.check(
    "chưa chọn cách thu, sân có tài khoản: chỉ chuyển khoản, giữ chỗ 60 phút",
    unset.created.status === 201 &&
      unset.info.json?.method === "bank_transfer" &&
      unset.info.json?.payos === false &&
      Boolean(unset.info.json?.qrUrl) &&
      unset.minutes === 60,
    show(unset.created) + " | " + show(unset.info) + " | phút " + unset.minutes,
  );
  // admin lưu lựa chọn qua API hồ sơ đối tác
  const save = await call("PUT", `/admin/partner-profiles/${A.partnerId}`, admin.token, {
    name: "E2E Doi tac A",
    isActive: true,
    paymentMethodPreference: "payos",
  });
  const savedPref = (
    await db.query("select payment_method_preference p from partners where id=$1", [A.partnerId])
  ).rows[0].p;
  t.check(
    "admin lưu cách thu tiền PayOS vào hồ sơ đối tác",
    save.status === 200 && savedPref === "payos" && save.json?.paymentMethodPreference === "payos",
    show(save),
  );
  const badPref = await call("PUT", `/admin/partner-profiles/${A.partnerId}`, admin.token, {
    name: "E2E Doi tac A",
    isActive: true,
    paymentMethodPreference: "momo",
  });
  t.check("cách thu không hợp lệ bị từ chối (400)", badPref.status === 400, show(badPref));
  // chọn PayOS nhưng chưa có khoá PayOS: dùng chuyển khoản
  const noKeys = await guestBook(360, 420);
  t.check(
    "chọn PayOS mà chưa có khoá: dùng chuyển khoản, giữ chỗ 60 phút",
    noKeys.created.status === 201 &&
      noKeys.info.json?.method === "bank_transfer" &&
      noKeys.minutes === 60,
    show(noKeys.created) + " | " + show(noKeys.info) + " | phút " + noKeys.minutes,
  );
  await call("PUT", `/admin/partner-profiles/${A.partnerId}`, admin.token, {
    name: "E2E Doi tac A",
    isActive: true,
    paymentMethodPreference: "bank_transfer_manual",
  });
  const manual = await guestBook(480, 540, vnDate(46));
  t.check(
    "chọn chuyển khoản xác nhận bằng ảnh: chuyển khoản, giữ chỗ 60 phút",
    manual.created.status === 201 &&
      manual.info.json?.method === "bank_transfer" &&
      manual.minutes === 60,
    show(manual.created) + " | " + show(manual.info),
  );

  /* ---------- 6c. Giảm giá khách quen ---------- */
  t.section("6c. Giảm giá khách quen");
  // các đường dẫn khách vãng lai giới hạn 20 lượt mỗi phút mỗi IP: chờ hết giới hạn của mục trước
  await sleep(61_000);
  const loyalDay = vnDate(47);
  const loyalSlot = guestSlot(480, 540, loyalDay);
  const regular = "0912345670"; // khách của đơn tại quầy đã hoàn thành ở mục 4: đã có 1 đơn thanh toán
  const quoteFor = (phone) =>
    call("POST", "/guest/court-bookings/quote", null, {
      courtId: idA,
      slots: [loyalSlot],
      ...(phone ? { phone } : {}),
    });
  const loyaltyOf = (r) => r.json?.system?.find((item) => item.type === "loyalty");
  const off = await quoteFor(regular);
  t.check(
    "mặc định tắt: khách đã có đơn vẫn không được giảm",
    off.status === 201 && !loyaltyOf(off) && off.json?.total === 220000,
    show(off),
  );
  const putLoyalty = (body) =>
    call("PUT", `/admin/partner-profiles/${A.partnerId}`, admin.token, {
      name: "E2E Doi tac A",
      isActive: true,
      paymentMethodPreference: "bank_transfer_manual",
      ...body,
    });
  const on = await putLoyalty({
    loyaltyDiscountEnabled: true,
    loyaltyDiscountRate2ndOrder: 10,
    loyaltyDiscountRate3rdPlus: 20,
  });
  const saved = (
    await db.query(
      "select loyalty_discount_enabled e, loyalty_discount_rate_2nd_order r2, loyalty_discount_rate_3rd_plus r3 from partners where id=$1",
      [A.partnerId],
    )
  ).rows[0];
  t.check(
    "admin bật và lưu 10% (đơn thứ 2), 20% (đơn thứ 3 trở đi) cho đối tác",
    on.status === 200 && saved.e === true && Number(saved.r2) === 10 && Number(saved.r3) === 20,
    show(on) + JSON.stringify(saved),
  );
  const second = await quoteFor(regular);
  t.check(
    "khách đã có 1 đơn thanh toán: giảm 10% (22000), tổng 198000",
    loyaltyOf(second)?.discountAmount === 22000 && second.json?.total === 198000,
    show(second),
  );
  const fresh = await quoteFor("0900000001");
  t.check(
    "khách chưa có đơn nào: không giảm",
    !loyaltyOf(fresh) && fresh.json?.total === 220000,
    show(fresh),
  );
  const anonymous = await quoteFor(null);
  t.check("báo giá không có số điện thoại: không giảm", !loyaltyOf(anonymous), show(anonymous));
  await db
    .query(
      "insert into court_bookings(code,court_id,status,buyer_name,buyer_phone,total_amount,paid_amount,deposit_amount,source,created_at,updated_at) select 'E2EL'||g, $1, 'confirmed', 'E2E Khach Quen', $2, 1, 1, 1, 'web', now(), now() from generate_series(1,1) g",
      [idA, regular],
    )
    .catch(() => null);
  const third = await quoteFor(regular);
  t.check(
    "khách đã có từ 2 đơn thanh toán: giảm 20% (44000)",
    loyaltyOf(third)?.discountAmount === 44000,
    show(third),
  );
  // đơn thật: tổng tiền lưu đã trừ giảm giá khách quen
  await db.query(
    "update court_bookings set expires_at = now() - interval '1 minute' where buyer_name like 'E2E %' and status='pending'",
  );
  await relax(db);
  const loyalCreated = await call("POST", "/guest/court-bookings", null, {
    courtId: idA,
    slots: [loyalSlot],
    buyer: { name: "E2E Khach Quen", phone: regular },
  });
  const total = (
    await db.query("select total_amount t, system_discount sd from court_bookings where code=$1", [
      loyalCreated.json?.code,
    ])
  ).rows[0];
  t.check(
    "tạo đơn thật: tổng 176000, khoản giảm hệ thống 44000",
    loyalCreated.status === 201 && Number(total?.t) === 176000 && Number(total?.sd) === 44000,
    show(loyalCreated) + JSON.stringify(total),
  );
  const turnedOff = await putLoyalty({ loyaltyDiscountEnabled: false });
  const disabled = await quoteFor(regular);
  t.check(
    "đối tác tắt riêng: không giảm dù có số điện thoại",
    turnedOff.status === 200 && !loyaltyOf(disabled),
    show(disabled),
  );
  const badRate = await putLoyalty({
    loyaltyDiscountEnabled: true,
    loyaltyDiscountRate2ndOrder: 150,
  });
  t.check("phần trăm ngoài 0–100 bị từ chối (400)", badRate.status === 400, show(badRate));

  /* ---------- 6d. Khách vãng lai mua và dùng gói nhiều buổi ---------- */
  t.section("6d. Khách vãng lai mua và dùng gói nhiều buổi");
  await sleep(61_000);
  const planRes = await call("POST", "/admin/court-packages/plans", admin.token, {
    courtId: idA,
    unitIds: [],
    name: "E2E Goi 2 buoi",
    sessionsCount: 2,
    price: 200000,
    validityDays: 30,
    isActive: true,
  });
  t.check("admin tạo gói 2 buổi cho sân A", planRes.status === 201, show(planRes));
  const plans = await call("GET", `/court-packages?courtId=${idA}`);
  t.check(
    "gói hiện ở danh sách bán công khai của sân",
    plans.json?.items?.some((item) => item.id === planRes.json?.id),
    show(plans),
  );
  await relax(db);
  const buyPkg = await call("POST", "/guest/court-package-orders", null, {
    planId: planRes.json?.id,
    buyer: guestBuyer,
  });
  t.check(
    "khách vãng lai tạo đơn mua gói: có mã G..., thông tin chuyển khoản, chưa thanh toán",
    buyPkg.status === 201 &&
      /^G\d{6}/.test(buyPkg.json?.code ?? "") &&
      buyPkg.json?.status === "pending" &&
      Boolean(buyPkg.json?.transfer?.qrUrl),
    show(buyPkg),
  );
  const pkgCode = buyPkg.json?.code;
  const pkgAgain = await call("POST", "/guest/court-package-orders", null, {
    planId: planRes.json?.id,
    buyer: guestBuyer,
  });
  t.check(
    "mua lại cùng gói khi còn đơn chờ: trả lại đơn cũ",
    pkgAgain.json?.code === pkgCode,
    show(pkgAgain),
  );
  const lookupOk = await call(
    "GET",
    `/guest/court-package-orders/${pkgCode}?phone=${guestBuyer.phone}`,
  );
  const lookupBad = await call("GET", `/guest/court-package-orders/${pkgCode}?phone=0900000002`);
  t.check(
    "tra đơn mua gói: đúng số điện thoại thấy, sai số điện thoại 404",
    lookupOk.status === 200 && lookupBad.status === 404,
    show(lookupOk) + " | " + show(lookupBad),
  );
  const pkgBefore = await call(
    "GET",
    `/guest/court-bookings/packages?courtId=${idA}&phone=${guestBuyer.phone}`,
  );
  t.check(
    "chưa thanh toán: chưa có gói nào dùng được",
    pkgBefore.json?.items?.length === 0,
    show(pkgBefore),
  );
  const confirm = await call(
    "POST",
    `/admin/court-package-orders/${buyPkg.json?.id}/confirm`,
    admin.token,
  );
  t.check(
    "admin xác nhận đã nhận tiền: gói được kích hoạt",
    confirm.status === 201 || confirm.status === 200,
    show(confirm),
  );
  const usable = await call(
    "GET",
    `/guest/court-bookings/packages?courtId=${idA}&phone=${guestBuyer.phone}`,
  );
  const pkg = usable.json?.items?.[0];
  t.check(
    "sau khi kích hoạt: gói 2 buổi dùng được theo số điện thoại",
    pkg && pkg.sessionsRemaining === 2,
    show(usable),
  );
  const otherPhone = await call(
    "GET",
    `/guest/court-bookings/packages?courtId=${idA}&phone=0900000003`,
  );
  t.check(
    "số điện thoại khác không thấy gói",
    otherPhone.json?.items?.length === 0,
    show(otherPhone),
  );
  const pkgDay = vnDate(48);
  const pkgSlots = [guestSlot(360, 420, pkgDay), guestSlot(420, 480, pkgDay)];
  const wrong = await call("POST", "/guest/court-bookings/quote", null, {
    courtId: idA,
    slots: pkgSlots,
    customerPackageId: pkg?.id,
    phone: "0900000003",
  });
  t.check("dùng gói bằng số điện thoại khác bị từ chối (422)", wrong.status === 422, show(wrong));
  const quote = await call("POST", "/guest/court-bookings/quote", null, {
    courtId: idA,
    slots: pkgSlots,
    customerPackageId: pkg?.id,
    phone: guestBuyer.phone,
  });
  t.check(
    "báo giá dùng gói: 2 buổi do gói chi trả, tổng 0",
    quote.json?.packageSessions === 2 && quote.json?.total === 0,
    show(quote),
  );
  await relax(db);
  // đơn mua gói cũng tính vào giới hạn 20 giây theo IP: lùi giờ tạo để không phải chờ
  await db.query(
    "update court_package_orders set created_at = now() - interval '10 minutes' where buyer_name like 'E2E %'",
  );

  const bookPkg = await call("POST", "/guest/court-bookings", null, {
    courtId: idA,
    slots: pkgSlots,
    buyer: guestBuyer,
    customerPackageId: pkg?.id,
  });
  t.check(
    "đặt sân bằng gói: đơn xác nhận ngay, không cần thanh toán",
    bookPkg.status === 201 && bookPkg.json?.status === "confirmed",
    show(bookPkg),
  );
  const pkgAfter = await call(
    "GET",
    `/guest/court-bookings/packages?courtId=${idA}&phone=${guestBuyer.phone}`,
  );
  t.check(
    "gói đã dùng hết buổi: không còn dùng được",
    pkgAfter.json?.items?.length === 0,
    show(pkgAfter),
  );

  /* ---------- 6e. Thuê vật tư có giới hạn tồn kho ---------- */
  t.section("6e. Thuê vật tư theo tồn kho");
  await sleep(61_000);
  const unitRes = await call("POST", "/admin/warehouse-units", admin.token, {
    name: `E2E cai ${stamp}`,
  });
  const itemRes = await call("POST", "/admin/warehouse-items", admin.token, {
    name: "E2E Vot cho thue",
    unitId: unitRes.json?.id,
    quantity: 3,
    quantityInUse: 0,
    unitPrice: 30000,
  });
  const rentalService = await call("POST", "/admin/court-services", admin.token, {
    name: "E2E Thue vot",
    description: "",
    price: 30000,
    unit: "cai",
    isActive: true,
    sortOrder: 0,
    warehouseItemId: itemRes.json?.id,
  });
  const plainService = await call("POST", "/admin/court-services", admin.token, {
    name: "E2E Nuoc suoi",
    description: "",
    price: 10000,
    unit: "chai",
    isActive: true,
    sortOrder: 1,
  });
  t.check(
    "admin tạo vật tư (3 cái), dịch vụ cho thuê gắn vật tư và một dịch vụ thường",
    itemRes.status === 201 && rentalService.status === 201 && plainService.status === 201,
    show(unitRes) + show(itemRes) + show(rentalService),
  );
  const assign = await call("PATCH", `/admin/courts/${idA}`, admin.token, {
    services: [
      { serviceId: rentalService.json?.id, priceOverride: null },
      { serviceId: plainService.json?.id, priceOverride: null },
    ],
  });
  t.check("gắn hai dịch vụ vào sân A", assign.status === 200, show(assign));
  const contact = await call("PATCH", `/admin/courts/${idA}`, admin.token, {
    wifi: "e2e-wifi",
    hotline: "0900000000",
    mapUrl: "https://maps.example.com/e2e",
    videoUrl: "https://video.example.com/e2e",
    videoRatio: "9:16",
    videoTitle: "E2E video",
  });
  t.check("sửa thông tin liên hệ và video của sân", contact.status === 200, show(contact));
  const badVideo = await call("PATCH", `/admin/courts/${idA}`, admin.token, {
    videoUrl: "khong-phai-link",
  });
  t.check("link video sai bị từ chối 400", badVideo.status === 400, show(badVideo));
  const publicCourt = await call("GET", `/public/courts/${courtA.json.slug}`);
  t.check(
    "trang sân hiện wifi, hotline, bản đồ và video",
    publicCourt.json?.wifi === "e2e-wifi" &&
      publicCourt.json?.hotline === "0900000000" &&
      publicCourt.json?.mapUrl === "https://maps.example.com/e2e" &&
      publicCourt.json?.video?.ratio === "9:16",
    show(publicCourt),
  );
  const rentalPublic = publicCourt.json?.services?.find(
    (item) => item.id === rentalService.json?.id,
  );
  const plainPublic = publicCourt.json?.services?.find((item) => item.id === plainService.json?.id);
  t.check(
    "trang sân báo vật tư cho thuê còn 3, dịch vụ thường không có tồn kho",
    rentalPublic?.rental === true &&
      rentalPublic?.stock === 3 &&
      plainPublic?.rental === false &&
      plainPublic?.stock === null,
    JSON.stringify(publicCourt.json?.services),
  );
  const rentDay = vnDate(49);
  const rentSlot = (start, end) => guestSlot(start, end, rentDay);
  await relax(db);
  const tooMany = await call("POST", "/guest/court-bookings", null, {
    courtId: idA,
    slots: [rentSlot(360, 420)],
    buyer: guestBuyer,
    services: [{ serviceId: rentalService.json?.id, quantity: 4 }],
  });
  t.check(
    "thuê 4 khi chỉ còn 3: bị từ chối 409 rental_stock",
    tooMany.status === 409 && tooMany.json?.code === "rental_stock",
    show(tooMany),
  );
  await relax(db);
  const enough = await call("POST", "/guest/court-bookings", null, {
    courtId: idA,
    slots: [rentSlot(360, 420)],
    buyer: guestBuyer,
    services: [
      { serviceId: rentalService.json?.id, quantity: 3 },
      { serviceId: plainService.json?.id, quantity: 2 },
    ],
  });
  t.check("thuê đủ 3 và 2 chai nước: đặt được", enough.status === 201, show(enough));
  const afterRent = await call("GET", `/public/courts/${courtA.json.slug}`);
  const stockLeft = afterRent.json?.services?.find((item) => item.id === rentalService.json?.id);
  t.check("sau khi thuê: vật tư hết, báo còn 0", stockLeft?.stock === 0, JSON.stringify(stockLeft));

  /* ---------- 7. Gói dịch vụ hết hạn ---------- */
  t.section("6f. Thông báo: khách nhận theo mốc đơn, chủ sân nhận đơn mới, chuông đọc được");
  const kinds = (
    await db.query(
      `select distinct n.kind from court_booking_notifications n
         join court_bookings b on b.id = n.booking_id
         join courts c on c.id = b.court_id where c.name like 'E2E %'`,
    )
  ).rows.map((row) => row.kind);
  t.check(
    "khách vãng lai đặt sân nhận thông báo chờ thanh toán (booking_created)",
    kinds.includes("booking_created"),
    kinds.join(","),
  );
  const bellA = await call("GET", "/admin/me/notifications", A.token);
  const bellB = await call("GET", "/admin/me/notifications", B.token);
  const titlesA = (bellA.json?.items ?? []).map((item) => item.title);
  t.check(
    'chuông của chủ sân A có "Đơn đặt sân mới" và số chưa đọc',
    bellA.status === 200 && titlesA.includes("Đơn đặt sân mới") && bellA.json.unread > 0,
    show(bellA).slice(0, 300),
  );
  t.check(
    "chuông của đối tác B không lẫn đơn của sân A",
    bellB.status === 200 && !(bellB.json?.items ?? []).some((item) => /E2E San A/.test(item.body)),
    show(bellB).slice(0, 200),
  );
  const firstId = bellA.json?.items?.find((item) => !item.read)?.id;
  const readOne = await call("POST", `/admin/me/notifications/${firstId}/read`, A.token);
  const readOther = await call("POST", `/admin/me/notifications/${firstId}/read`, B.token);
  t.check(
    "đánh dấu một thông báo đã đọc giảm số chưa đọc; đối tác khác không đọc hộ được",
    readOne.status === 201 || readOne.status === 200
      ? readOne.json?.unread === bellA.json.unread - 1 &&
          readOther.json?.unread === bellB.json.unread
      : false,
    `${readOne.status}:${readOne.json?.unread}/${bellA.json?.unread} ${readOther.status}:${readOther.json?.unread}/${bellB.json?.unread}`,
  );
  const readAll = await call("POST", "/admin/me/notifications/read-all", A.token);
  t.check("đọc tất cả: số chưa đọc về 0", readAll.json?.unread === 0, show(readAll).slice(0, 200));
  const bellClosed = await call("GET", "/admin/me/notifications", customer.token);
  t.check(
    "khách không dùng được chuông của quản lý (403)",
    bellClosed.status === 403,
    show(bellClosed),
  );

  t.section("6g. Xác nhận thanh toán gói: bắt buộc mã giao dịch ngân hàng, mỗi mã một lần");
  const payPlan = (await db.query("select id from subscription_plans order by id limit 1")).rows[0];
  const newPayment = async (status, suffix) =>
    (
      await db.query(
        `insert into subscription_payments(partner_id, plan_id, transaction_code, amount_vnd, months, status, source, created_at, updated_at)
         values($1, $2, $3, 100000, 1, $4, 'bank_transfer', now(), now()) returning id`,
        [A.partnerId, payPlan.id, `E2E${stamp}${suffix}`.slice(0, 20).toUpperCase(), status],
      )
    ).rows[0].id;
  const payOne = await newPayment("pending", "P1");
  const payTwo = await newPayment("pending", "P2");
  const payExpired = await newPayment("expired", "P3");
  const confirmUrl = (id) => `/admin/subscription-plans/payments/${id}/confirm`;
  const noRef = await call("POST", confirmUrl(payOne), admin.token, { amount: 100000 });
  t.check("không có mã giao dịch ngân hàng: 400", noRef.status === 400, show(noRef));
  const blankRef = await call("POST", confirmUrl(payOne), admin.token, {
    amount: 100000,
    reference: "   ",
  });
  t.check("mã giao dịch trống: 400", blankRef.status === 400, show(blankRef));
  const okConfirm = await call("POST", confirmUrl(payOne), admin.token, {
    amount: 100000,
    reference: `E2EREF${stamp}`,
  });
  const savedPay = (
    await db.query("select status, bank_reference from subscription_payments where id = $1", [
      payOne,
    ])
  ).rows[0];
  t.check(
    "có mã giao dịch và đủ tiền: xác nhận, lưu đúng bank_reference",
    [200, 201].includes(okConfirm.status) &&
      savedPay.status === "paid" &&
      savedPay.bank_reference === `E2EREF${stamp}`,
    `${show(okConfirm).slice(0, 150)} | ${JSON.stringify(savedPay)}`,
  );
  const dupRef = await call("POST", confirmUrl(payTwo), admin.token, {
    amount: 100000,
    reference: `E2EREF${stamp}`,
  });
  t.check("dùng lại mã giao dịch của giao dịch khác: 409", dupRef.status === 409, show(dupRef));
  const expiredConfirm = await call("POST", confirmUrl(payExpired), admin.token, {
    amount: 100000,
    reference: `E2EREF${stamp}X`,
  });
  t.check(
    "giao dịch đã hết hạn không xác nhận tay được: 409",
    expiredConfirm.status === 409,
    show(expiredConfirm),
  );
  const payAgain = await call("POST", confirmUrl(payOne), admin.token, {
    amount: 100000,
    reference: `E2EREF${stamp}Y`,
  });
  t.check("giao dịch đã thanh toán xác nhận lại: 409", payAgain.status === 409, show(payAgain));
  const lowAmount = await call("POST", confirmUrl(payTwo), admin.token, {
    amount: 50000,
    reference: `E2EREF${stamp}Z`,
  });
  t.check("số tiền thấp hơn giao dịch: 422", lowAmount.status === 422, show(lowAmount));

  t.section(
    "6h. Đối tác xử lý vòng đời đơn: huỷ, hoàn tiền, biên lai; không đụng đơn của đối tác khác",
  );
  const lifeBuyer = { name: "E2E Khach Hoan", phone: "0912345671" };
  const lifeSlot = { unitId: unitA, date: vnDate(50), startMinute: 360, endMinute: 420 };
  const lifeBooking = await call("POST", `${P}/bookings`, A.token, {
    courtId: idA,
    slots: [lifeSlot],
    buyer: lifeBuyer,
    status: "confirmed",
    paidAmount: 100000,
    paymentMethod: "cash",
  });
  const lifeId = lifeBooking.json?.id;
  t.check(
    "A tạo đơn đã thu tiền để thử huỷ và hoàn",
    lifeBooking.status === 201,
    show(lifeBooking).slice(0, 200),
  );
  const listOwn = await call("GET", "/admin/court-bookings?limit=100", A.token);
  const listOther = await call("GET", "/admin/court-bookings?limit=100", B.token);
  t.check(
    "danh sách đơn: A thấy đơn của mình, B không thấy",
    listOwn.status === 200 &&
      JSON.stringify(listOwn.json).includes(lifeBooking.json?.code) &&
      listOther.status === 200 &&
      !JSON.stringify(listOther.json).includes(lifeBooking.json?.code),
    `${listOwn.status}/${listOther.status}`,
  );
  const detailOwn = await call("GET", `/admin/court-bookings/${lifeId}`, A.token);
  const detailOther = await Promise.all([
    call("GET", `/admin/court-bookings/${lifeId}`, B.token),
    call("POST", `/admin/court-bookings/${lifeId}/cancel`, B.token, { reason: "x" }),
    call("POST", `/admin/court-bookings/${lifeId}/collect`, B.token, { amount: 1, method: "cash" }),
    call("POST", `/admin/court-bookings/${lifeId}/approve-transfer`, B.token),
  ]);
  t.check(
    "A xem được chi tiết; B xem, huỷ, thu tiền, duyệt biên lai đơn của A đều bị chặn",
    detailOwn.status === 200 && detailOther.every((r) => r.status === 403 || r.status === 404),
    `${detailOwn.status} | ${detailOther.map((r) => r.status).join("/")}`,
  );
  const noProof = await call("POST", `/admin/court-bookings/${lifeId}/approve-transfer`, A.token);
  t.check(
    "A duyệt biên lai khi đơn chưa có biên lai: 422 (đã qua kiểm quyền)",
    noProof.status === 422,
    show(noProof),
  );
  const deleteDenied = await call("DELETE", `/admin/court-bookings/${lifeId}`, A.token);
  t.check("đối tác không xoá hẳn được đơn (403)", deleteDenied.status === 403, show(deleteDenied));
  const cancelled = await call("POST", `/admin/court-bookings/${lifeId}/cancel`, A.token, {
    reason: "Khách báo bận",
    refundAmount: 100000,
  });
  t.check(
    "A huỷ đơn đã thu tiền kèm hoàn 100000: thành công",
    [200, 201].includes(cancelled.status),
    show(cancelled).slice(0, 200),
  );
  const refundsA = await call("GET", "/admin/court-refunds?status=pending&limit=100", A.token);
  const refundsB = await call("GET", "/admin/court-refunds?status=pending&limit=100", B.token);
  const refund = (refundsA.json?.items ?? []).find((item) => item.code === lifeBooking.json?.code);
  t.check(
    "khoản hoàn chờ xử lý hiện ở A, không hiện ở B",
    Boolean(refund) && !JSON.stringify(refundsB.json).includes(lifeBooking.json?.code),
    `${JSON.stringify(refundsA.json).slice(0, 200)}`,
  );
  const refundByB = await call("POST", `/admin/court-refunds/${refund?.id}/complete`, B.token, {
    method: "cash",
  });
  t.check("B không hoàn tiền hộ khoản của A (404)", refundByB.status === 404, show(refundByB));
  const refundByA = await call("POST", `/admin/court-refunds/${refund?.id}/complete`, A.token, {
    method: "cash",
  });
  t.check(
    "A hoàn tiền khoản của mình: thành công",
    [200, 201].includes(refundByA.status),
    show(refundByA),
  );
  const paymentsA = await call("GET", "/admin/court-payments", A.token);
  t.check(
    "A xem được danh sách giao dịch thanh toán của mình (200)",
    paymentsA.status === 200,
    show(paymentsA).slice(0, 150),
  );
  const randomProof = await call(
    "GET",
    `/media/private?path=proof/2026/12/${"0".repeat(8)}-0000-0000-0000-${"0".repeat(12)}.jpg`,
    A.token,
  );
  const cccdFile = await call(
    "GET",
    `/media/private?path=cccd/2026/12/${"0".repeat(8)}-0000-0000-0000-${"0".repeat(12)}.jpg`,
    A.token,
  );
  t.check(
    "đối tác không đọc được tệp riêng tư không phải biên lai của đơn mình (404)",
    randomProof.status === 404 && cccdFile.status === 404,
    `${randomProof.status}/${cccdFile.status}`,
  );

  t.section("7. Gói dịch vụ hết hạn bị khoá");
  const locked = await call("GET", `${P}/overview`, C.token);
  t.check(
    "đối tác hết hạn gói: 402 subscription_expired",
    locked.status === 402 && locked.json?.code === "subscription_expired",
    show(locked),
  );
  const lockedCourts = await call("GET", `${P}/courts`, C.token);
  t.check("mọi route khu đối tác đều bị khoá", lockedCourts.status === 402, show(lockedCourts));
  const stillA = await call("GET", `${P}/overview`, A.token);
  t.check("đối tác khác không bị ảnh hưởng", stillA.status === 200, show(stillA));
}

try {
  await main();
} catch (error) {
  t.fail(`Dừng giữa chừng: ${error.message}`);
  console.log(`\nLỖI: ${error.message}`);
} finally {
  const step = async (label, sql, params = []) => {
    try {
      await db.query(sql, params);
    } catch (error) {
      console.log(`  (${label}: ${error.message.slice(0, 90)})`);
    }
  };
  await step(
    "lượt thuê vật tư",
    "delete from warehouse_item_rentals where warehouse_item_id in (select id from warehouse_items where name like 'E2E %')",
  );
  await cleanup(db, { phones: [phoneCustomer], adminIds });
  console.log("Dọn riêng khu đối tác");
  await step(
    "slot",
    "delete from court_booking_slots where unit_id in (select cu.id from court_units cu join courts c on c.id=cu.court_id where c.name like 'E2E %')",
  );
  await step(
    "đơn mua gói",
    "delete from court_package_orders where court_id in (select id from courts where name like 'E2E %')",
  );
  await step(
    "gói đã bán (khách vãng lai)",
    "delete from court_customer_packages where court_id in (select id from courts where name like 'E2E %')",
  );
  await step(
    "dịch vụ sân",
    "delete from court_service_assigns where service_id in (select id from court_services where name like 'E2E %')",
  );
  await step("dịch vụ", "delete from court_services where name like 'E2E %'");
  await step(
    "phiếu kiểm kê",
    "delete from warehouse_stock_check_items where warehouse_stock_check_id in (select id from warehouse_stock_checks where partner_id = any($1))",
    [partnerIds],
  );
  await step(
    "phiếu kiểm kê (đầu phiếu)",
    "delete from warehouse_stock_checks where partner_id = any($1)",
    [partnerIds],
  );
  await step(
    "phiếu xuất",
    "delete from warehouse_stock_out_items where warehouse_stock_out_id in (select id from warehouse_stock_outs where partner_id = any($1))",
    [partnerIds],
  );
  await step(
    "phiếu xuất (đầu phiếu)",
    "delete from warehouse_stock_outs where partner_id = any($1)",
    [partnerIds],
  );
  await step(
    "phiếu nhập",
    "delete from warehouse_stock_in_items where warehouse_stock_in_id in (select id from warehouse_stock_ins where partner_id = any($1))",
    [partnerIds],
  );
  await step(
    "phiếu nhập (đầu phiếu)",
    "delete from warehouse_stock_ins where partner_id = any($1)",
    [partnerIds],
  );
  await step(
    "điều chỉnh tồn",
    "delete from warehouse_item_adjustments where warehouse_item_id in (select id from warehouse_items where name like 'E2E %')",
  );
  await step("vật tư", "delete from warehouse_items where name like 'E2E %'");
  await step("đơn vị tính", "delete from warehouse_units where name like 'E2E %'");
  await step("bảng giá nâng cao", "delete from court_price_boards where name like 'E2E %'");
  await step("camera", "delete from court_cameras where name like 'E2E %'");
  await step("mã giảm giá", "delete from court_coupons where name like 'E2E %'");
  await step("sân", "delete from courts where name like 'E2E %'");
  await step(
    "tài khoản nhận tiền",
    "delete from partner_sepay_accounts where partner_id = any($1)",
    [partnerIds],
  );
  await step(
    "nhân viên đối tác",
    "delete from staff_court_access where user_id in (select id from users where email like 'e2e-staff-%')",
  );
  await step(
    "vai trò nhân viên",
    "delete from model_has_roles where model_id in (select id from users where email like 'e2e-staff-%')",
  );
  await step(
    "nhật ký nhân viên",
    "delete from audit_logs where user_id in (select id from users where email like 'e2e-staff-%')",
  );
  await step("tài khoản nhân viên", "delete from users where email like 'e2e-staff-%'");
  await step(
    "quyền của vai trò đối tác",
    "delete from role_has_permissions where role_id in (select id from roles where name like 'p:%e2e-%')",
  );
  await step("vai trò đối tác", "delete from roles where name like 'p:%e2e-%'");
  await step(
    "thông báo trong ứng dụng",
    "delete from notifications where created_at >= $1 and type in ('booking', 'system')",
    [startedAt],
  );
  await step("nhật ký thao tác", "delete from audit_logs where user_id = any($1)", [userIds]);
  await step("tài khoản đối tác", "delete from users where id = any($1)", [userIds]);
  await step(
    "giao dịch gói dịch vụ",
    "delete from subscription_payments where partner_id = any($1)",
    [partnerIds],
  );
  await step("gói đã đăng ký", "delete from partner_subscriptions where partner_id = any($1)", [
    partnerIds,
  ]);
  await step("đối tác", "delete from partners where id = any($1)", [partnerIds]);
  if (planCreated)
    await step("gói mẫu", "delete from subscription_plans where id=$1", [planCreated]);
  const left = await db.query(
    "select (select count(*) from courts where name like 'E2E %') c, (select count(*) from partners where id = any($1)) p, (select count(*) from users where email like 'e2e-partner-%') u",
    [partnerIds],
  );
  console.log(
    `  còn lại: sân ${left.rows[0].c}, đối tác ${left.rows[0].p}, tài khoản ${left.rows[0].u}`,
  );
  await db.end();
}
process.exit(t.summary());
