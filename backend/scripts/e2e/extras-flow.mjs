/**
 * Kiểm thử đầu cuối các phần phụ của đặt sân: dịch vụ, mã giảm giá (áp, giới hạn lượt, trả lượt khi đơn hết hạn), gói
 * nhiều buổi, huấn luyện viên (giá, trùng giờ). Chạy: `npm run e2e:extras` (backend đang chạy, cổng mặc định 4000).
 *
 * AN TOÀN: chỉ chạy khi DATABASE_URL trỏ vào máy này. Tự tạo admin, khách, mã giảm giá, gói và huấn luyện viên tên
 * "E2E ..." rồi dọn sạch ở cuối kể cả khi lỗi. Cần OTP_MODE=dev. Biến tuỳ chọn: API_URL, E2E_COURT.
 */
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import {
  COURT,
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
  vnDate,
} from "./lib.mjs";

const db = await connectDb();
const t = runner();
const stamp = Date.now().toString().slice(-6);
const phoneA = `09170${stamp.slice(-5)}`;
const phoneB = `09171${stamp.slice(-5)}`;
const adminIds = [];
const code = `E2ECP${stamp}`;

const startedAt = new Date(Date.now() - 5000);

/** Bố cục trang có sẵn trong database, trả lại sau khi kiểm thử (null là chưa đụng tới) */
let savedLayouts = null;

async function main() {
  const health = await call("GET", "/health").catch(() => null);
  if (!health || health.status !== 200) {
    console.error(`Backend không phản hồi tại ${process.env.API_URL ?? "http://127.0.0.1:4000"}.`);
    process.exit(2);
  }

  t.section("Chuẩn bị");
  const admin = await createAdmin(db, stamp);
  adminIds.push(admin.id);
  const A = await registerCustomer(phoneA, "E2E Khach A");
  const B = await registerCustomer(phoneB, "E2E Khach B");
  t.check(
    "admin tạm và hai khách tạm",
    Boolean(admin.token && A.token && B.token),
    A.error ?? B.error,
  );
  if (!admin.token || !A.token || !B.token) throw new Error("Chuẩn bị thất bại.");
  const free = await findFreeDay(8);
  t.check("có ngày còn đủ khung giờ trống", Boolean(free));
  if (!free) throw new Error("Không có khung giờ trống.");
  const { day, units } = free;
  const main = units.find((u) => u.cells.length >= 8);
  const other = units.find((u) => u.id !== main.id);
  const cells = main.cells;
  const slot = (i, unit = main) => slotOf(unit.id, day, cells[i]);
  const base = cells[0].price;
  console.log(`  dùng ${main.name}, ngày ${day}, giá khung ${base}`);

  /* ---------- 1. Dịch vụ ---------- */
  t.section("1. Dịch vụ chọn lúc đặt");
  const detail = await call("GET", "/public/courts/pickleball-sai-gon-cs1");
  const services = detail.json?.services ?? [];
  t.check("sân có dịch vụ để thử", services.length >= 2, show(detail).slice(0, 120));
  if (services.length >= 2) {
    const [s1, s2] = services;
    const lines = [
      { serviceId: s1.id, quantity: 2 },
      { serviceId: s2.id, quantity: 1 },
    ];
    const expected = s1.price * 2 + s2.price;
    const q = await call("POST", "/court-bookings/quote", A.token, {
      courtId: COURT,
      slots: [slot(0)],
      services: lines,
    });
    t.check("báo giá: tiền dịch vụ đúng", q.json?.serviceTotal === expected, show(q));
    t.check(
      "báo giá: tổng gồm dịch vụ",
      q.json?.total ===
        q.json?.subtotal -
          q.json?.promotionDiscount -
          q.json?.systemDiscount -
          q.json?.couponDiscount +
          expected,
      show(q),
    );
    await relax(db);
    const created = await call("POST", "/court-bookings", A.token, {
      courtId: COURT,
      slots: [slot(0)],
      services: lines,
    });
    t.check("đặt kèm dịch vụ thành công", created.status === 201, show(created));
    t.check(
      "tổng đơn bằng báo giá",
      created.json?.totalAmount === q.json?.total,
      `${created.json?.totalAmount} vs ${q.json?.total}`,
    );
    const rows = await db.query(
      "select kind, quantity, amount from court_booking_extras where booking_id=$1 order by id",
      [created.json?.id],
    );
    const svcList = await call(
      "GET",
      `/admin/court-bookings?q=${created.json?.code}&hasServices=1`,
      admin.token,
    );
    t.check(
      "lọc có dịch vụ kèm: đơn có dịch vụ xuất hiện",
      svcList.json?.items?.length === 1 && svcList.json.items[0].id === created.json?.id,
      show(svcList).slice(0, 200),
    );
    await db.query(
      "insert into court_booking_payments(booking_id,kind,method,amount,status,paid_at,created_at,updated_at) values($1,'payment','cash',1000,'paid',now(),now(),now())",
      [created.json?.id],
    );
    const cashList = await call(
      "GET",
      `/admin/court-bookings?q=${created.json?.code}&method=cash`,
      admin.token,
    );
    const cardList = await call(
      "GET",
      `/admin/court-bookings?q=${created.json?.code}&method=bank_transfer`,
      admin.token,
    );
    t.check(
      "lọc theo phương thức: đơn đã thu tiền mặt có ở 'cash', không có ở 'bank_transfer'",
      cashList.json?.items?.length === 1 && cardList.json?.items?.length === 0,
      `${show(cashList).slice(0, 120)} | ${show(cardList).slice(0, 120)}`,
    );
    // --- Hoá đơn có tệp đính kèm ---
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    const sendInvoice = async (buffer, type, name) => {
      const form = new FormData();
      form.append("file", new Blob([buffer], { type }), name);
      const res = await globalThis.fetch(`${api}/media/invoice`, {
        method: "POST",
        headers: { Authorization: `Bearer ${admin.token}` },
        body: form,
      });
      return { status: res.status, json: await res.json().catch(() => null) };
    };
    const pdfBytes = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from("e2e hoa don")]);
    const upPdf = await sendInvoice(pdfBytes, "application/pdf", "hd.pdf");
    t.check(
      "tải tệp hoá đơn PDF lên",
      upPdf.status === 201 && /^invoice\/.*\.pdf$/.test(upPdf.json?.path ?? ""),
      show(upPdf),
    );
    const upHtml = await sendInvoice(
      Buffer.from("<html><script>1</script></html>"),
      "text/html",
      "x.xml",
    );
    t.check("tệp HTML đội lốt bị từ chối 415", upHtml.status === 415, show(upHtml));
    const upBig = await sendInvoice(
      Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(10 * 1024 * 1024)]),
      "application/pdf",
      "big.pdf",
    );
    t.check("tệp quá 10 MB bị từ chối", upBig.status === 413, show(upBig));
    const inv = await db.query(
      "insert into court_invoice_requests(booking_id,customer_id,company_name,tax_code,address,email,status) values($1,$2,'E2E Cong ty','0123456789','E2E dia chi','e2e@example.com','pending') returning id",
      [created.json?.id, A.id],
    );
    const invoiceId = Number(inv.rows[0].id);
    const issued = await call("POST", `/admin/court-invoices/${invoiceId}/issue`, admin.token, {
      number: "E2E-001",
      filePath: upPdf.json?.path,
    });
    t.check("xuất hoá đơn kèm tệp", issued.status === 201 || issued.status === 200, show(issued));
    const mineInv = await call("GET", "/court-invoices", A.token);
    t.check(
      "khách thấy hoá đơn có tệp",
      mineInv.json?.items?.some((item) => item.id === invoiceId && item.hasInvoiceFile === true),
      show(mineInv).slice(0, 200),
    );
    const dl = await globalThis.fetch(`${api}/court-invoices/${invoiceId}/file`, {
      headers: { Authorization: `Bearer ${A.token}` },
    });
    const dlBody = Buffer.from(await dl.arrayBuffer());
    t.check(
      "khách tải đúng tệp PDF của mình",
      dl.status === 200 &&
        dl.headers.get("content-type") === "application/pdf" &&
        dlBody.equals(pdfBytes),
      `HTTP ${dl.status}`,
    );
    const dlOther = await globalThis.fetch(`${api}/court-invoices/${invoiceId}/file`, {
      headers: { Authorization: `Bearer ${B.token}` },
    });
    t.check("khách khác không tải được (404)", dlOther.status === 404, `HTTP ${dlOther.status}`);
    const reply0 = await call("POST", "/admin/court-ratings/999999999/reply", admin.token, {
      reply: "   ",
    });
    t.check("trả lời đánh giá bắt buộc có nội dung (400)", reply0.status === 400, show(reply0));
    const unreply = await call("DELETE", "/admin/court-ratings/999999999/reply", admin.token);
    t.check("gỡ phản hồi của đánh giá không tồn tại: 404", unreply.status === 404, show(unreply));
    await db.query("delete from court_invoice_requests where id=$1", [invoiceId]);
    const { rm } = await import("node:fs/promises");
    await rm(`storage/private/${upPdf.json?.path}`, { force: true });
    t.check(
      "đơn lưu đúng 2 dòng dịch vụ",
      rows.rows.length === 2 && rows.rows.every((r) => r.kind === "service"),
      JSON.stringify(rows.rows),
    );
    const bad = await call("POST", "/court-bookings/quote", A.token, {
      courtId: COURT,
      slots: [slot(1)],
      services: [{ serviceId: 999999, quantity: 1 }],
    });
    t.check("dịch vụ không thuộc sân bị 404", bad.status === 404, show(bad));
  }

  /* ---------- 1b. Quản lý khách của admin ---------- */
  t.section("1b. Admin sửa SĐT, xác thực SĐT, gán mã hàng loạt");
  const newPhone = `09172${stamp.slice(-5)}`;
  const clash = await call("PATCH", `/admin/customer-accounts/${A.id}`, admin.token, {
    fullName: "E2E Khach A",
    phone: phoneB,
  });
  t.check("đổi sang SĐT của khách khác bị từ chối 409", clash.status === 409, show(clash));
  const changed = await call("PATCH", `/admin/customer-accounts/${A.id}`, admin.token, {
    fullName: "E2E Khach A",
    phone: newPhone,
  });
  t.check(
    "đổi SĐT thành công, số mới chưa xác thực",
    changed.status === 200 &&
      changed.json?.phone === newPhone &&
      changed.json?.phoneVerified === false,
    show(changed),
  );
  const verified = await call("PATCH", `/admin/customer-accounts/${A.id}`, admin.token, {
    fullName: "E2E Khach A",
    phoneVerified: true,
  });
  t.check("admin đánh dấu đã xác thực", verified.json?.phoneVerified === true, show(verified));
  const listed = await call(
    "GET",
    `/admin/customer-accounts?q=${encodeURIComponent(newPhone)}`,
    admin.token,
  );
  t.check(
    "danh sách có cột số lần không đến sân",
    typeof listed.json?.items?.[0]?.noShowCount === "number",
    show(listed),
  );
  const bulkCoupon = await call("POST", "/admin/court-coupons", admin.token, {
    code: `${code}B`,
    name: "E2E ma hang loat",
    type: "percentage",
    value: 5,
    applyType: "all_courts",
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  const assigned = await call("POST", "/admin/customer-accounts/assign-coupon", admin.token, {
    couponId: bulkCoupon.json?.id,
    customerIds: [A.id, B.id],
  });
  t.check(
    "gán mã cho 2 khách",
    assigned.status === 201 && assigned.json?.assigned === 2,
    show(assigned),
  );
  const assignedAgain = await call("POST", "/admin/customer-accounts/assign-coupon", admin.token, {
    couponId: bulkCoupon.json?.id,
    customerIds: [A.id, B.id],
  });
  t.check(
    "gán lại: bỏ qua cả 2",
    assignedAgain.json?.assigned === 0 && assignedAgain.json?.skipped === 2,
    show(assignedAgain),
  );

  const mineOf = async (all) =>
    (await call("GET", `/court-coupons/mine${all ? "?all=1" : ""}`, A.token)).json?.items ?? [];
  const bulkCode = `${code}B`;
  const stateNow = async () => (await mineOf(true)).find((item) => item.code === bulkCode)?.state;
  t.check(
    "mã của tôi: còn dùng được thì có ở danh sách mặc định, state usable",
    (await mineOf(false)).some((item) => item.code === bulkCode) && (await stateNow()) === "usable",
  );
  await db.query("update court_coupons set is_active=false where code=$1", [bulkCode]);
  t.check(
    "mã đã tắt: mất khỏi danh sách mặc định, còn ở '?all=1' với state disabled",
    !(await mineOf(false)).some((item) => item.code === bulkCode) &&
      (await stateNow()) === "disabled",
  );
  await db.query(
    "update court_coupons set is_active=true, end_at=now() - interval '1 day' where code=$1",
    [bulkCode],
  );
  t.check("mã hết hạn: state expired", (await stateNow()) === "expired");
  await db.query(
    "update court_coupons set end_at=null, usage_limit=1, used_count=1 where code=$1",
    [bulkCode],
  );
  t.check("mã hết lượt: state exhausted", (await stateNow()) === "exhausted");
  await db.query(
    "update court_coupons set usage_limit=null, used_count=0, start_at=now() + interval '2 day' where code=$1",
    [bulkCode],
  );
  t.check("mã chưa đến ngày: state upcoming", (await stateNow()) === "upcoming");

  // Trả SĐT về như cũ để bước dọn dẹp (theo SĐT) xoá đúng khách tạm
  await call("PATCH", `/admin/customer-accounts/${A.id}`, admin.token, {
    fullName: "E2E Khach A",
    phone: phoneA,
  });

  /* ---------- 1c. Hồ sơ nhân viên ---------- */
  t.section("1c. Nhân viên có mã, ngày vào làm, giới tính, địa chỉ");
  const staffPhone = `09173${stamp.slice(-5)}`;
  const staff = await call("POST", "/admin/staff-users", admin.token, {
    fullName: "E2E Nhan vien",
    email: `e2e.staff.${stamp}@example.com`,
    phone: staffPhone,
    password: "E2e-pass-12345",
    employeeCode: `NV${stamp}`,
    hireDate: "2026-01-15",
    gender: "female",
    address: "E2E dia chi",
  });
  t.check(
    "tạo nhân viên kèm hồ sơ",
    staff.status === 201 &&
      staff.json?.profile?.employeeCode === `NV${stamp}` &&
      staff.json?.profile?.hireDate === "2026-01-15" &&
      staff.json?.profile?.gender === "female",
    show(staff),
  );
  const staffEdit = await call("PUT", `/admin/staff-users/${staff.json?.id}`, admin.token, {
    fullName: "E2E Nhan vien",
    email: `e2e.staff.${stamp}@example.com`,
    phone: staffPhone,
    employeeCode: `NV${stamp}X`,
    address: "",
  });
  t.check(
    "sửa hồ sơ: đổi mã, xoá địa chỉ",
    staffEdit.status === 200 &&
      staffEdit.json?.profile?.employeeCode === `NV${stamp}X` &&
      staffEdit.json?.profile?.address === null,
    show(staffEdit),
  );
  if (staff.json?.id) {
    await db.query("delete from employees where user_id=$1", [staff.json.id]);
    await db.query("delete from users where id=$1", [staff.json.id]);
  }

  /* ---------- 1d. Nhân viên giới hạn cơ sở ---------- */
  t.section("1d. Nhân viên giới hạn cơ sở chỉ thấy mã giảm giá và khuyến mãi của sân mình");
  const roleName = `e2e-scope-${stamp}`;
  const roleRes = await call("POST", "/admin/roles", admin.token, {
    name: roleName,
    permissions: [
      "view_any_court_marketing",
      "create_court_marketing",
      "update_court_marketing",
      "delete_court_marketing",
    ],
  });
  const scopeEmail = `e2e.scope.${stamp}@example.com`;
  const scopePass = "E2e-pass-12345";
  const scoped = await call("POST", "/admin/staff-users", admin.token, {
    fullName: "E2E Nhan vien scope",
    email: scopeEmail,
    password: scopePass,
    roles: [roleName],
  });
  const scopeSet = await call("PUT", `/admin/staff-users/${scoped.json?.id}/scope`, admin.token, {
    courtIds: [COURT],
    onlyOwnBookings: false,
  });
  const staffLogin = await call("POST", "/auth/staff/login", null, {
    login: scopeEmail,
    password: scopePass,
  });
  const staffToken = staffLogin.json?.accessToken ?? staffLogin.json?.tokens?.accessToken;
  t.check(
    "chuẩn bị vai trò, nhân viên, phạm vi và đăng nhập",
    roleRes.status === 201 &&
      scoped.status === 201 &&
      scopeSet.status === 200 &&
      Boolean(staffToken),
    `${show(roleRes)} | ${show(scoped)} | ${show(scopeSet)} | ${show(staffLogin)}`,
  );
  const otherCourt = (
    await db.query("select id from courts where id <> $1 and deleted_at is null limit 1", [COURT])
  ).rows[0]?.id;
  const inScope = await call("POST", "/admin/court-coupons", admin.token, {
    code: `${code}S`,
    name: "E2E ma trong pham vi",
    type: "percentage",
    value: 5,
    applyType: "specific_court",
    courtId: COURT,
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  const allCoupon = await call("POST", "/admin/court-coupons", admin.token, {
    code: `${code}A`,
    name: "E2E ma moi san",
    type: "percentage",
    value: 5,
    applyType: "all_courts",
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  const staffList = await call("GET", "/admin/court-coupons", staffToken);
  const codes = (staffList.json?.items ?? []).map((item) => item.code);
  t.check(
    "nhân viên thấy mã gắn sân mình, không thấy mã áp mọi sân",
    staffList.status === 200 && codes.includes(`${code}S`) && !codes.includes(`${code}A`),
    show(staffList),
  );
  const staffAll = await call("POST", "/admin/court-coupons", staffToken, {
    code: `${code}T`,
    name: "E2E mo moi san",
    type: "percentage",
    value: 5,
    applyType: "all_courts",
    startAt: new Date().toISOString(),
    isActive: true,
  });
  t.check("nhân viên không tạo được mã áp mọi sân (403)", staffAll.status === 403, show(staffAll));
  if (otherCourt) {
    const staffOther = await call("POST", "/admin/court-coupons", staffToken, {
      code: `${code}U`,
      name: "E2E san khac",
      type: "percentage",
      value: 5,
      applyType: "specific_court",
      courtId: Number(otherCourt),
      startAt: new Date().toISOString(),
      isActive: true,
    });
    t.check(
      "không tạo được mã cho sân ngoài phạm vi (403)",
      staffOther.status === 403,
      show(staffOther),
    );
    const promoOther = await call("POST", "/admin/court-promotions", staffToken, {
      name: "E2E khuyen mai san khac",
      type: "percentage",
      value: 10,
      startAt: new Date().toISOString(),
      endAt: new Date(Date.now() + 86_400_000).toISOString(),
      courtId: Number(otherCourt),
    });
    t.check(
      "không tạo được khuyến mãi cho sân ngoài phạm vi (403)",
      promoOther.status === 403,
      show(promoOther),
    );
  }
  const staffOwn = await call("POST", "/admin/court-coupons", staffToken, {
    code: `${code}V`,
    name: "E2E san minh",
    type: "percentage",
    value: 5,
    applyType: "specific_court",
    courtId: COURT,
    startAt: new Date().toISOString(),
    isActive: true,
  });
  t.check("tạo được mã cho sân của mình", staffOwn.status === 201, show(staffOwn));
  const staffReadAll = await call("GET", `/admin/court-coupons/${allCoupon.json?.id}`, staffToken);
  t.check(
    "không xem được mã áp mọi sân theo mã số (403)",
    staffReadAll.status === 403,
    show(staffReadAll),
  );
  if (scoped.json?.id) {
    const sid = scoped.json.id;
    await db.query("delete from staff_court_access where user_id=$1", [sid]);
    await db.query("delete from staff_data_scopes where user_id=$1", [sid]);
    await db.query("delete from model_has_roles where model_id=$1", [sid]);
    await db.query("delete from audit_logs where user_id=$1", [sid]);
    await db.query("delete from users where id=$1", [sid]);
  }
  await db.query(
    "delete from role_has_permissions where role_id in (select id from roles where name=$1)",
    [roleName],
  );
  await db.query("delete from roles where name=$1", [roleName]);

  /* ---------- 1d2. Quyền chi tiết: chỉ view_any thì xem được danh sách, không mở được bản ghi ---------- */
  t.section("1d2. Quyền chi tiết từng màn hình: xem danh sách, xem chi tiết, xoá hàng loạt");
  const viewRole = `e2e-view-${stamp}`;
  const viewRoleRes = await call("POST", "/admin/roles", admin.token, {
    name: viewRole,
    permissions: ["view_any_court_coupons", "delete_court_marketing"],
  });
  const viewEmail = `e2e.view.${stamp}@example.com`;
  const viewUser = await call("POST", "/admin/staff-users", admin.token, {
    fullName: "E2E Nhan vien chi xem",
    email: viewEmail,
    password: scopePass,
    roles: [viewRole],
  });
  const viewLogin = await call("POST", "/auth/staff/login", null, {
    login: viewEmail,
    password: scopePass,
  });
  const viewToken = viewLogin.json?.accessToken ?? viewLogin.json?.tokens?.accessToken;
  t.check(
    "chuẩn bị vai trò chỉ xem",
    viewRoleRes.status === 201 && viewUser.status === 201 && Boolean(viewToken),
    `${show(viewRoleRes)} | ${show(viewUser)} | ${show(viewLogin)}`,
  );
  const viewList = await call("GET", "/admin/court-coupons", viewToken);
  const adminCoupons = await call("GET", "/admin/court-coupons", admin.token);
  const couponId = (adminCoupons.json?.items ?? adminCoupons.json ?? [])[0]?.id;
  const viewOne = await call("GET", `/admin/court-coupons/${couponId ?? 1}`, viewToken);
  const viewDelete = await call("DELETE", "/admin/court-bookings/999999999", viewToken);
  const viewBulk = await call("DELETE", "/admin/court-bookings", viewToken, { ids: [1] });
  const viewRoles = await call("GET", "/admin/roles", admin.token);
  const viewMine = (viewRoles.json?.items ?? viewRoles.json ?? []).find?.(
    (r) => r.name === viewRole,
  );
  t.check("xem danh sách: 200", viewList.status === 200, show(viewList));
  t.check("mở một bản ghi khi chỉ có view_any: 403", viewOne.status === 403, show(viewOne));
  t.check(
    "xoá một bản ghi khi không có quyền delete: 403",
    viewDelete.status === 403,
    show(viewDelete),
  );
  t.check("xoá hàng loạt khi không có delete_any: 403", viewBulk.status === 403, show(viewBulk));
  t.check(
    "quyền nhóm cũ delete_court_marketing quy đổi thành delete + delete_any của màn hình",
    Boolean(viewMine?.permissions?.includes("delete_court_packages")) &&
      Boolean(viewMine?.permissions?.includes("delete_any_court_packages")),
    JSON.stringify(viewMine?.permissions),
  );
  if (viewUser.json?.id) {
    const vid = viewUser.json.id;
    await db.query("delete from model_has_roles where model_id=$1", [vid]);
    await db.query("delete from audit_logs where user_id=$1", [vid]);
    await db.query("delete from users where id=$1", [vid]);
  }
  await db.query(
    "delete from role_has_permissions where role_id in (select id from roles where name=$1)",
    [viewRole],
  );
  await db.query("delete from roles where name=$1", [viewRole]);

  /* ---------- 1d3. Gói đối tác: slug, nổi bật, tính năng thêm, giá landing ---------- */
  t.section("1d3. Gói đối tác: slug sửa được, nổi bật, tính năng quảng cáo, giá landing");
  const planSlug = `e2e-goi-${stamp}`;
  const planBase = {
    name: `E2E Goi ${stamp}`,
    priceVnd: 100000,
    periodMonths: 1,
    trialMonths: 0,
    periodDiscounts: {},
    isDefault: false,
    isActive: false,
    sortOrder: 0,
  };
  const planNew = await call("POST", "/admin/subscription-plans", admin.token, {
    ...planBase,
    slug: planSlug,
    isHighlighted: true,
    extraFeatures: ["Hỗ trợ 24/7", "Đào tạo nhân viên"],
    landingAddonPrice: 500000,
  });
  t.check(
    "tạo gói có slug, nổi bật, tính năng thêm, giá landing",
    planNew.status === 201 &&
      planNew.json?.slug === planSlug &&
      planNew.json?.isHighlighted === true &&
      planNew.json?.extraFeatures?.length === 2 &&
      planNew.json?.landingAddonPrice === 500000,
    show(planNew),
  );
  const planBad = await call("POST", "/admin/subscription-plans", admin.token, {
    ...planBase,
    slug: "Sai Slug!",
    isHighlighted: false,
    extraFeatures: [],
  });
  t.check("slug sai định dạng bị từ chối (400)", planBad.status === 400, show(planBad));
  const planDup = await call("POST", `/admin/subscription-plans`, admin.token, {
    ...planBase,
    name: `E2E Goi trung ${stamp}`,
    slug: planSlug,
    isHighlighted: false,
    extraFeatures: [],
  });
  t.check(
    "tạo gói trùng slug vẫn có slug khác (tự thêm hậu tố)",
    planDup.status === 201 && planDup.json?.slug !== planSlug,
    show(planDup),
  );
  const planEdit = await call("PUT", `/admin/subscription-plans/${planNew.json?.id}`, admin.token, {
    ...planBase,
    slug: `${planSlug}-moi`,
    isHighlighted: false,
    extraFeatures: [],
    landingAddonPrice: null,
  });
  t.check(
    "sửa slug, bỏ nổi bật, xoá tính năng thêm và giá landing",
    planEdit.status === 200 &&
      planEdit.json?.slug === `${planSlug}-moi` &&
      planEdit.json?.isHighlighted === false &&
      planEdit.json?.extraFeatures?.length === 0 &&
      planEdit.json?.landingAddonPrice === null,
    show(planEdit),
  );
  await db.query("delete from subscription_plans where name like $1", [`E2E Goi%${stamp}`]);

  /* ---------- 1e. Kho: xuất Excel phiếu, QR vật tư, ngày kiểm kê ---------- */
  t.section("1e. Kho: xuất Excel, QR vật tư, ngày kiểm kê chỉnh được");
  const unitRes = await call("POST", "/admin/warehouse-units", admin.token, {
    name: `E2E don vi ${stamp}`,
  });
  const itemRes = await call("POST", "/admin/warehouse-items", admin.token, {
    name: `E2E vat tu ${stamp}`,
    sku: `E2E-SKU-${stamp}`,
    unitId: unitRes.json?.id,
    quantity: 5,
  });
  t.check(
    "tạo đơn vị và vật tư có SKU",
    unitRes.status === 201 && itemRes.status === 201,
    `${show(unitRes)} | ${show(itemRes)}`,
  );
  const qrRes = await call("GET", `/admin/warehouse-items/${itemRes.json?.id}/qr`, admin.token);
  t.check(
    "QR của vật tư là ảnh PNG chứa SKU",
    qrRes.status === 200 &&
      qrRes.json?.sku === `E2E-SKU-${stamp}` &&
      Buffer.from(qrRes.json?.png ?? "", "base64")
        .subarray(1, 4)
        .toString() === "PNG",
    show(qrRes),
  );
  const pastAt = "2026-01-10T03:00:00.000Z";
  const checkRes = await call("POST", "/admin/warehouse-stock-checks", admin.token, {
    checkedAt: pastAt,
    items: [{ itemId: itemRes.json?.id, actualQuantity: 4 }],
  });
  t.check(
    "phiếu kiểm kê giữ đúng ngày đã chọn",
    checkRes.status === 201 && checkRes.json?.checkedAt === pastAt,
    show(checkRes),
  );
  const futureCheck = await call("POST", "/admin/warehouse-stock-checks", admin.token, {
    checkedAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
    items: [{ itemId: itemRes.json?.id, actualQuantity: 4 }],
  });
  t.check("ngày kiểm kê ở tương lai bị từ chối 400", futureCheck.status === 400, show(futureCheck));
  const moveCheck = await call(
    "PUT",
    `/admin/warehouse-stock-checks/${checkRes.json?.id}`,
    admin.token,
    {
      checkedAt: "2026-01-11T03:00:00.000Z",
      items: [{ itemId: itemRes.json?.id, actualQuantity: 4 }],
    },
  );
  t.check(
    "sửa phiếu đổi được ngày kiểm kê",
    moveCheck.status === 200 && moveCheck.json?.checkedAt === "2026-01-11T03:00:00.000Z",
    show(moveCheck),
  );
  for (const path of ["stock-ins", "stock-outs", "stock-checks"]) {
    const ex = await call("GET", `/admin/warehouse-${path}/export`, admin.token);
    t.check(
      `xuất Excel ${path}: có tệp .xlsx`,
      ex.status === 200 &&
        String(ex.json?.filename).endsWith(".xlsx") &&
        Buffer.from(ex.json?.xlsx ?? "", "base64")
          .subarray(0, 2)
          .toString() === "PK",
      show(ex),
    );
  }
  if (itemRes.json?.id) {
    const itemId = itemRes.json.id;
    await db.query("delete from warehouse_stock_check_items where warehouse_item_id=$1", [itemId]);
    await db.query(
      "delete from warehouse_stock_checks where id not in (select warehouse_stock_check_id from warehouse_stock_check_items) and created_by=$1",
      [admin.id],
    );
    await db.query("delete from warehouse_item_adjustments where warehouse_item_id=$1", [itemId]);
    await db.query("delete from warehouse_items where id=$1", [itemId]);
  }
  if (unitRes.json?.id)
    await db.query("delete from warehouse_units where id=$1", [unitRes.json.id]);

  /* ---------- 1f. Gửi thử email ---------- */
  t.section("1f. Gửi thử email theo cấu hình SMTP");
  const noSmtp = await call("POST", "/admin/integration-settings/test-email", admin.token, {
    to: "e2e@example.com",
  });
  t.check(
    "chưa cấu hình SMTP: báo 422 smtp_not_configured",
    noSmtp.status === 422 && noSmtp.json?.code === "smtp_not_configured",
    show(noSmtp),
  );
  const badTo = await call("POST", "/admin/integration-settings/test-email", admin.token, {
    to: "khong-phai-email",
  });
  t.check("email nhận sai bị từ chối 400", badTo.status === 400, show(badTo));
  const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "SMTP_TIMEOUT"];
  try {
    await call("PUT", "/admin/integration-settings", admin.token, {
      values: {
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: "19",
        SMTP_FROM: "e2e@example.com",
        SMTP_TIMEOUT: "3",
      },
    });
    const unreachable = await call("POST", "/admin/integration-settings/test-email", admin.token, {
      to: "e2e@example.com",
    });
    t.check(
      "máy chủ SMTP không kết nối được: báo 502 smtp_failed",
      unreachable.status === 502 && unreachable.json?.code === "smtp_failed",
      show(unreachable),
    );
  } finally {
    await call("PUT", "/admin/integration-settings", admin.token, {
      values: Object.fromEntries(smtpKeys.map((key) => [key, ""])),
    });
  }

  /* ---------- 1g. Hồ sơ đối tác: tạo, ảnh CCCD, xoá ---------- */
  t.section("1g. Admin tạo đối tác, tải ảnh CCCD, xoá đối tác");
  const newPartnerPhone = `09174${stamp.slice(-5)}`;
  const createdIds = [];
  const mkPartner = () =>
    call("POST", "/admin/partner-profiles", admin.token, {
      name: `E2E Doi tac ${stamp}`,
      representativeName: "E2E Chu so huu",
      phone: newPartnerPhone,
      email: `e2e.partner.${stamp}@example.com`,
      partnerType: "court",
    });
  const madePartner = await mkPartner();
  if (madePartner.json?.id) createdIds.push(madePartner.json.id);
  t.check(
    "tạo đối tác: duyệt ngay, có mật khẩu tạm",
    madePartner.status === 201 && typeof madePartner.json?.password === "string",
    show(madePartner),
  );
  const dupPartner = await mkPartner();
  t.check("tạo trùng số điện thoại bị từ chối 409", dupPartner.status === 409, show(dupPartner));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from("e2e-fake-png-body"),
  ]);
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "cccd.png");
  const uploadRes = await globalThis.fetch(
    `${process.env.API_URL ?? "http://127.0.0.1:4000"}/media/cccd`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${admin.token}` },
      body: form,
    },
  );
  const uploaded = await uploadRes.json().catch(() => null);
  t.check(
    "tải ảnh CCCD lên (riêng tư)",
    uploadRes.status === 201 && Boolean(uploaded?.path),
    JSON.stringify(uploaded),
  );
  const profileBody = (extra) => ({
    name: `E2E Doi tac ${stamp}`,
    isActive: true,
    ...extra,
  });
  const setFront = await call(
    "PUT",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
    profileBody({ representativeIdFront: uploaded?.path }),
  );
  t.check(
    "gắn ảnh CCCD mặt trước vào hồ sơ",
    setFront.status === 200 && setFront.json?.representativeIdFront === uploaded?.path,
    show(setFront),
  );
  const keepFront = await call(
    "PUT",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
    profileBody({}),
  );
  t.check(
    "không gửi trường ảnh thì giữ nguyên",
    keepFront.json?.representativeIdFront === uploaded?.path,
    show(keepFront),
  );
  const fakePath = "cccd/2026/01/00000000-0000-0000-0000-000000000000.png";
  const missingFile = await call(
    "PUT",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
    profileBody({ representativeIdBack: fakePath }),
  );
  t.check("ảnh chưa tải lên bị từ chối 400", missingFile.status === 400, show(missingFile));
  const badPath = await call(
    "PUT",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
    profileBody({ representativeIdBack: "../etc/passwd" }),
  );
  t.check("đường dẫn sai dạng bị từ chối 400", badPath.status === 400, show(badPath));
  const clearFront = await call(
    "PUT",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
    profileBody({ representativeIdFront: null }),
  );
  t.check("gỡ ảnh CCCD", clearFront.json?.representativeIdFront === null, show(clearFront));
  const delPartner = await call(
    "DELETE",
    `/admin/partner-profiles/${madePartner.json?.id}`,
    admin.token,
  );
  t.check("xoá đối tác chưa có sân", delPartner.status === 200, show(delPartner));
  const again2 = await mkPartner();
  if (again2.json?.id) createdIds.push(again2.json.id);
  t.check("sau khi xoá, số điện thoại tạo lại được", again2.status === 201, show(again2));
  for (const pid of createdIds) {
    for (const sql of [
      "delete from users where partner_id=$1",
      "delete from partner_subscriptions where partner_id=$1",
      "delete from partner_status_logs where partner_id=$1",
      "delete from partners where id=$1",
    ]) {
      await db.query(sql, [pid]).catch(() => undefined);
    }
  }
  if (uploaded?.path) {
    const { rm } = await import("node:fs/promises");
    await rm(`storage/private/${uploaded.path}`, { force: true });
  }

  /* ---------- 1k. Biểu mẫu liên hệ có tệp đính kèm ---------- */
  t.section("1k. Biểu mẫu có tệp đính kèm: định dạng, 10 MB, giới hạn 10 lần/phút");
  const apiBase = process.env.API_URL ?? "http://127.0.0.1:4000";
  const madeForm = await call("POST", "/admin/cms-forms", admin.token, {
    name: `E2E Lien he ${stamp}`,
    submitButtonText: "Gui",
    fields: [
      { type: "text", label: "Ho ten", name: "ten", isRequired: true },
      { type: "file", label: "Tep dinh kem", name: "tep", isRequired: true },
    ],
    emailSettings: [],
  });
  const formId = madeForm.json?.id;
  t.check(
    "admin tạo biểu mẫu có trường tệp",
    madeForm.status === 201 && Boolean(formId),
    show(madeForm).slice(0, 200),
  );
  const publicForm = await call("GET", `/public/forms/${formId}`, null);
  t.check(
    "biểu mẫu công khai trả cả trường tệp",
    publicForm.json?.fields?.some((field) => field.type === "file" && field.name === "tep"),
    show(publicForm).slice(0, 200),
  );
  const sendForm = async (fields, file) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    if (file)
      body.append("tep", new Blob([file.bytes], { type: "application/octet-stream" }), file.name);
    const res = await globalThis.fetch(`${apiBase}/public/forms/${formId}/submit`, {
      method: "POST",
      body,
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const xlsxBytes = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("e2e-xlsx-body"),
  ]);
  const okForm = await sendForm({ ten: "E2E Khach" }, { bytes: xlsxBytes, name: "bao-gia.xlsx" });
  t.check(
    "gửi kèm tệp Excel: thành công",
    okForm.status === 201 || okForm.status === 200,
    show(okForm),
  );
  const stored = (
    await db.query(
      "select v.value from form_field_values v join form_fields f on f.id=v.form_field_id join form_submissions s on s.id=v.form_submission_id where s.form_id=$1 and f.type='file'",
      [formId],
    )
  ).rows[0]?.value;
  const storedPath = String(stored ?? "").split("|")[0];
  t.check(
    "DB lưu đường dẫn riêng tư và tên tệp gốc",
    /^form\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.xlsx$/.test(storedPath) &&
      String(stored).endsWith("|bao-gia.xlsx"),
    String(stored),
  );
  const viewFile = await globalThis.fetch(
    `${apiBase}/media/private?path=${encodeURIComponent(storedPath)}`,
    {
      headers: { Authorization: `Bearer ${admin.token}` },
    },
  );
  t.check(
    "admin xem được tệp, khách không đăng nhập thì không",
    viewFile.status === 200 &&
      Buffer.from(await viewFile.arrayBuffer()).equals(xlsxBytes) &&
      (await globalThis.fetch(`${apiBase}/media/private?path=${encodeURIComponent(storedPath)}`))
        .status === 401,
  );
  const noFile = await sendForm({ ten: "E2E Khach" }, null);
  t.check("thiếu tệp bắt buộc: 422", noFile.status === 422, show(noFile));
  const exe = await sendForm(
    { ten: "E2E Khach" },
    { bytes: Buffer.from("MZ\x90\x00e2e-exe"), name: "virus.exe" },
  );
  t.check("tệp .exe bị từ chối", exe.status === 422, show(exe));
  const fakeXlsx = await sendForm(
    { ten: "E2E Khach" },
    { bytes: Buffer.from("khong phai zip"), name: "gia.xlsx" },
  );
  t.check("tệp .xlsx giả (không phải zip) bị từ chối", fakeXlsx.status === 422, show(fakeXlsx));
  let limited = null;
  for (let i = 0; i < 12 && !limited; i++) {
    const res = await sendForm({ ten: "E2E Nhanh" }, null);
    if (res.status === 429) limited = res;
  }
  t.check(
    "quá 10 lần mỗi phút: 429",
    limited?.status === 429,
    limited ? show(limited) : "không bị chặn",
  );
  const setForm = await call("PUT", "/admin/integration-settings", admin.token, {
    values: { CONTACT_FORM_ID: String(formId) },
  });
  const contactInfo = await call("GET", "/public/contact", null);
  t.check(
    "đặt biểu mẫu liên hệ ở Cài đặt: trang liên hệ nhận mã",
    setForm.status === 200 && contactInfo.json?.formId === formId,
    show(contactInfo),
  );
  await call("PUT", "/admin/integration-settings", admin.token, {
    values: { CONTACT_FORM_ID: "" },
  });
  const badSetting = await call("PUT", "/admin/integration-settings", admin.token, {
    values: { CONTACT_FORM_ID: "abc" },
  });
  t.check("mã biểu mẫu không phải số bị từ chối 422", badSetting.status === 422, show(badSetting));
  if (formId) {
    await db.query(
      "delete from form_field_values where form_submission_id in (select id from form_submissions where form_id=$1)",
      [formId],
    );
    await db.query("delete from form_submissions where form_id=$1", [formId]);
    await call("DELETE", `/admin/cms-forms/${formId}`, admin.token);
  }
  if (storedPath) {
    const { rm } = await import("node:fs/promises");
    await rm(`storage/private/${storedPath}`, { force: true });
  }
  /* ---------- 1i. Sửa thông tin đơn ---------- */
  t.section("1i. Admin sửa thông tin đơn");
  const toEdit = await call("POST", "/admin/court-bookings", admin.token, {
    courtId: COURT,
    slots: [slotOf(main.id, day, cells[7])],
    buyer: { name: "E2E Khach sua don", phone: `09176${stamp.slice(-5)}` },
    paymentMethod: "cash",
  });
  const editId = toEdit.json?.id;
  const edited = await call("PATCH", `/admin/court-bookings/${editId}`, admin.token, {
    buyerName: "E2E Khach da sua",
    buyerPhone: `09177${stamp.slice(-5)}`,
    buyerEmail: "e2e.sua@example.com",
    teamName: "E2E Doi A",
    description: "E2E mo ta",
    note: "E2E ghi chu",
  });
  t.check(
    "sửa thông tin đơn: tên, SĐT, email, đội, mô tả, ghi chú",
    toEdit.status === 201 &&
      edited.status === 200 &&
      edited.json?.buyer?.name === "E2E Khach da sua" &&
      edited.json?.buyer?.phone === `09177${stamp.slice(-5)}` &&
      edited.json?.buyer?.email === "e2e.sua@example.com" &&
      edited.json?.teamName === "E2E Doi A" &&
      edited.json?.description === "E2E mo ta" &&
      edited.json?.note === "E2E ghi chu",
    `${show(toEdit).slice(0, 120)} | ${show(edited).slice(0, 200)}`,
  );
  const badEdit = await call("PATCH", `/admin/court-bookings/${editId}`, admin.token, {
    buyerPhone: "123",
  });
  t.check("số điện thoại sai bị từ chối 400", badEdit.status === 400, show(badEdit));
  const keepEdit = await call("PATCH", `/admin/court-bookings/${editId}`, admin.token, {
    adminNote: "E2E ghi chu noi bo",
  });
  t.check(
    "chỉ gửi ghi chú nội bộ thì giữ nguyên thông tin còn lại",
    keepEdit.json?.buyer?.name === "E2E Khach da sua" && keepEdit.json?.teamName === "E2E Doi A",
    show(keepEdit).slice(0, 200),
  );
  // --- Trục thanh toán: chưa thu -> thu một phần -> thu đủ -> hoàn tiền ---
  const payList = async (payment) =>
    (
      await call(
        "GET",
        `/admin/court-bookings?q=${toEdit.json?.code}&payment=${payment}`,
        admin.token,
      )
    ).json?.items ?? [];
  const payOf = async () =>
    (await call("GET", `/admin/court-bookings/${editId}`, admin.token)).json;
  const payS1 = await payOf();
  t.check(
    "chưa thu: paymentStatus unpaid, có ở bộ lọc Chưa thu",
    payS1?.paymentStatus === "unpaid" &&
      (await payList("unpaid")).length === 1 &&
      (await payList("paid")).length === 0,
    JSON.stringify({ s: payS1?.paymentStatus, total: payS1?.totalAmount, paid: payS1?.paidAmount }),
  );
  const half = Math.max(1, Math.floor((payS1?.totalAmount ?? 2) / 2));
  await call("POST", `/admin/court-bookings/${editId}/collect`, admin.token, {
    amount: half,
    method: "cash",
  });
  const payS2 = await payOf();
  t.check(
    "thu một phần: partial, có ở bộ lọc Thu một phần, không còn ở Chưa thu",
    payS2?.paymentStatus === "partial" &&
      (await payList("partial")).length === 1 &&
      (await payList("unpaid")).length === 0,
    JSON.stringify({
      s: payS2?.paymentStatus,
      paid: payS2?.paidAmount,
      total: payS2?.totalAmount,
    }),
  );
  await call("POST", `/admin/court-bookings/${editId}/collect`, admin.token, {
    amount: (payS2?.totalAmount ?? 0) - (payS2?.paidAmount ?? 0),
    method: "bank_transfer",
  });
  const payS3 = await payOf();
  t.check(
    "thu đủ: paid, có ở bộ lọc Đã thu đủ",
    payS3?.paymentStatus === "paid" && (await payList("paid")).length === 1,
    JSON.stringify({ s: payS3?.paymentStatus, paid: payS3?.paidAmount }),
  );
  await call("POST", `/admin/court-bookings/${editId}/cancel`, admin.token, { reason: "E2E huy" });
  const payS4 = await payOf();
  t.check(
    "huỷ đơn đã thu: có khoản hoàn, paymentStatus refund_pending, có ở bộ lọc Có hoàn tiền",
    payS4?.paymentStatus === "refund_pending" && (await payList("refund")).length === 1,
    JSON.stringify({ s: payS4?.paymentStatus, status: payS4?.status }),
  );
  const badPay = await call("GET", "/admin/court-bookings?payment=khong-co", admin.token);
  t.check("bộ lọc thanh toán ngoài danh sách bị từ chối 400", badPay.status === 400, show(badPay));
  if (editId) await db.query("delete from court_bookings where id=$1", [editId]);
  /* ---------- 1h. Đặt định kỳ có dịch vụ và thu đủ tiền ---------- */
  t.section("1h. Đặt định kỳ: dịch vụ thêm và thu đủ tiền ngay");
  const svcOfCourt = (
    await call("GET", "/public/courts/pickleball-sai-gon-cs1")
  ).json?.services?.find((item) => !item.rental);
  const seriesBody = {
    courtId: COURT,
    unitId: main.id,
    startDate: day,
    weeks: 2,
    startMinute: cells[7].start,
    endMinute: cells[7].end,
    buyer: { name: "E2E Khach dinh ky", phone: `09175${stamp.slice(-5)}` },
    skipUnavailable: true,
    services: svcOfCourt ? [{ serviceId: svcOfCourt.id, quantity: 1 }] : [],
    paidNow: true,
    paymentMethod: "bank_transfer",
  };
  const preview = await call("POST", "/admin/court-series", admin.token, {
    ...seriesBody,
    dryRun: true,
  });
  t.check(
    "xem trước chuỗi: tổng gồm dịch vụ của mỗi buổi",
    preview.status === 201 &&
      preview.json?.servicesPerSession === (svcOfCourt?.price ?? 0) &&
      preview.json?.total === preview.json?.available * (cells[7].price + (svcOfCourt?.price ?? 0)),
    show(preview).slice(0, 250),
  );
  const madeSeries = await call("POST", "/admin/court-series", admin.token, seriesBody);
  const seriesId = madeSeries.json?.series?.id;
  t.check(
    "tạo chuỗi định kỳ",
    madeSeries.status === 201 && Boolean(seriesId),
    show(madeSeries).slice(0, 250),
  );
  if (seriesId) {
    const rows = await db.query(
      "select b.total_amount, b.paid_amount, b.extra_amount, (select count(*) from court_booking_payments p where p.booking_id=b.id and p.method='bank_transfer' and p.status='paid') pay, (select count(*) from court_booking_extras x where x.booking_id=b.id) ex from court_bookings b where b.series_id=$1",
      [seriesId],
    );
    const per = cells[7].price + (svcOfCourt?.price ?? 0);
    t.check(
      "mỗi buổi: tổng gồm dịch vụ, đã thu đủ bằng chuyển khoản, có dòng dịch vụ",
      rows.rows.length >= 1 &&
        rows.rows.every(
          (r) =>
            Number(r.total_amount) === per &&
            Number(r.paid_amount) === per &&
            Number(r.pay) === 1 &&
            Number(r.ex) === (svcOfCourt ? 1 : 0),
        ),
      JSON.stringify(rows.rows),
    );
    await db.query("delete from court_bookings where series_id=$1", [seriesId]);
    await db.query("delete from court_booking_series where id=$1", [seriesId]);
  }
  const badSvc = await call("POST", "/admin/court-series", admin.token, {
    ...seriesBody,
    services: [{ serviceId: 999999999, quantity: 1 }],
    dryRun: true,
  });
  t.check("dịch vụ không có ở sân bị từ chối 404", badSvc.status === 404, show(badSvc));
  /* ---------- 1j. Đăng ký đối tác công khai: email bắt buộc, mã tra cứu ---------- */
  t.section("1j. Đăng ký đối tác: email bắt buộc, tra cứu trạng thái bằng mã");
  const signPhone = `09178${stamp.slice(-5)}`;
  const signEmail = `e2e.dangky.${stamp}@example.com`;
  const signBody = {
    name: `E2E Dang ky ${stamp}`,
    partnerType: "court",
    representativeName: "E2E Nguoi dang ky",
    phone: signPhone,
    email: signEmail,
    address: "E2E dia chi, Phuong 1, TP HCM",
  };
  // Đăng ký công khai giới hạn 5 lần/phút/IP: gặp 429 (vừa chạy kịch bản trước đó) thì chờ hết phút rồi thử lại
  const signupCall = async (body) => {
    let res = await call("POST", "/partner-signups", null, body);
    if (res.status === 429) {
      await sleep(61_000);
      res = await call("POST", "/partner-signups", null, body);
    }
    return res;
  };
  const noEmail = await signupCall({ ...signBody, email: undefined });
  t.check("thiếu email bị từ chối 400", noEmail.status === 400, show(noEmail));
  const signedUp = await signupCall(signBody);
  const signToken = signedUp.json?.token;
  t.check(
    "đăng ký thành công, trả mã tra cứu",
    signedUp.status === 201 && /^[0-9a-f]{48}$/.test(signToken ?? ""),
    show(signedUp),
  );
  const storedToken = (
    await db.query("select onboarding_token from partners where email=$1", [signEmail])
  ).rows[0]?.onboarding_token;
  t.check(
    "DB chỉ lưu bản băm của mã, không lưu mã gốc",
    typeof storedToken === "string" && storedToken !== signToken && storedToken.length === 64,
    String(storedToken).slice(0, 20),
  );
  const dupEmail = await signupCall({ ...signBody, phone: `09179${stamp.slice(-5)}` });
  t.check("trùng email bị từ chối 409", dupEmail.status === 409, show(dupEmail));
  const pendingStatus = await call("GET", `/partner-signups/status/${signToken}`, null);
  t.check(
    "tra cứu: đang chờ duyệt, không lộ lý do",
    pendingStatus.status === 200 &&
      pendingStatus.json?.status === "pending" &&
      pendingStatus.json?.rejectReason === null,
    show(pendingStatus),
  );
  const signId = (await db.query("select id from partners where email=$1", [signEmail])).rows[0]
    ?.id;
  const rejected = await call("POST", `/admin/partner-signups/${signId}/reject`, admin.token, {
    reason: "E2E thiếu giấy tờ",
  });
  const rejectedStatus = await call("GET", `/partner-signups/status/${signToken}`, null);
  t.check(
    "sau khi từ chối: tra cứu thấy lý do",
    rejected.status < 300 &&
      rejectedStatus.json?.status === "rejected" &&
      rejectedStatus.json?.rejectReason === "E2E thiếu giấy tờ",
    show(rejectedStatus),
  );
  const badToken = await call("GET", `/partner-signups/status/${"0".repeat(48)}`, null);
  t.check("mã không tồn tại: 404", badToken.status === 404, show(badToken));
  const badFormat = await call("GET", "/partner-signups/status/abc", null);
  t.check("mã sai dạng: 400", badFormat.status === 400, show(badFormat));
  if (signId) {
    await db
      .query("delete from partner_status_logs where partner_id=$1", [signId])
      .catch(() => undefined);
    await db.query("delete from partners where id=$1", [signId]).catch(() => undefined);
  }
  /* ---------- 1j2. Quản trị toàn quyền nhận thông báo khi có đăng ký đối tác mới ---------- */
  t.section("1j2. Chuông thông báo của quản trị: đăng ký đối tác mới");
  const adminBell = await call("GET", "/admin/me/notifications", admin.token);
  t.check(
    'quản trị toàn quyền nhận "Đối tác đăng ký mới chờ duyệt" ở chuông',
    adminBell.status === 200 &&
      (adminBell.json?.items ?? []).some((item) => item.title === "Đối tác đăng ký mới chờ duyệt"),
    show(adminBell).slice(0, 300),
  );

  /* ---------- 1l. Bình luận bài viết ---------- */
  t.section("1l. Bình luận bài viết: gửi, xem, ghim, ẩn, phản hồi, giới hạn");
  const postSlug = `e2e-bai-viet-${stamp}`;
  const postKey = createHash("sha1").update(postSlug).digest("hex").slice(0, 36);
  const cBase = `/public/comments/post/${postSlug}`;
  // Gửi bình luận giới hạn 10 lần/phút/IP: gặp 429 (vừa chạy kịch bản trước đó) thì chờ hết phút rồi thử lại
  const cPost = async (body) => {
    let res = await call("POST", cBase, null, body);
    if (res.status === 429) {
      await sleep(61_000);
      res = await call("POST", cBase, null, body);
    }
    return res;
  };
  const c1 = await cPost({ name: "E2E Nguoi doc", text: "<b>Bai hay</b> lam" });
  t.check(
    "gửi bình luận: hiện ngay, đã bỏ thẻ HTML",
    c1.status === 201 && c1.json?.text === "Bai hay lam" && c1.json?.name === "E2E Nguoi doc",
    show(c1),
  );
  const shortName = await call("POST", cBase, null, { name: "A", text: "noi dung hop le" });
  const shortText = await call("POST", cBase, null, { name: "E2E Ten", text: "a" });
  t.check(
    "tên quá ngắn hoặc bình luận quá ngắn: 400",
    shortName.status === 400 && shortText.status === 400,
    `${shortName.status}/${shortText.status}`,
  );
  const badSlug = await call("POST", "/public/comments/post/bad%20slug%3Cscript", null, {
    name: "E2E Ten",
    text: "noi dung hop le",
  });
  t.check("slug sai dạng bị từ chối 400", badSlug.status === 400, show(badSlug));
  const c2 = await cPost({ name: "E2E Nguoi hai", text: "Binh luan thu hai" });
  const cList = await call("GET", cBase, null);
  t.check(
    "danh sách: 2 bình luận, mới nhất trước",
    cList.status === 200 && cList.json?.total === 2 && cList.json?.items?.[0]?.id === c2.json?.id,
    show(cList).slice(0, 200),
  );
  const otherPost = await call("GET", "/public/comments/post/e2e-bai-khac", null);
  t.check("bình luận của bài khác không lẫn sang", otherPost.json?.total === 0, show(otherPost));
  const pinned = await call("PUT", `/admin/comments/${c1.json?.id}`, admin.token, {
    isPinned: true,
  });
  const afterPin = await call("GET", cBase, null);
  t.check(
    "bình luận được ghim lên đầu",
    pinned.status === 200 &&
      afterPin.json?.items?.[0]?.id === c1.json?.id &&
      afterPin.json?.items?.[0]?.pinned === true,
    show(afterPin).slice(0, 200),
  );
  const replied = await call("POST", `/admin/comments/${c1.json?.id}/replies`, admin.token, {
    text: "Cam on ban",
  });
  const withReply = await call("GET", cBase, null);
  t.check(
    "phản hồi của quản trị hiện dưới bình luận",
    replied.status < 300 && withReply.json?.items?.[0]?.replies?.[0]?.text === "Cam on ban",
    show(withReply).slice(0, 250),
  );
  await call("PUT", `/admin/comments/${c2.json?.id}`, admin.token, { isVisible: false });
  const afterHide = await call("GET", cBase, null);
  t.check(
    "bình luận bị ẩn không còn ở danh sách công khai",
    afterHide.json?.total === 1,
    show(afterHide).slice(0, 200),
  );
  let throttled = null;
  for (let i = 0; i < 12 && !throttled; i++) {
    const res = await call("POST", cBase, null, {
      name: "E2E Nhanh",
      text: `Binh luan nhanh ${i}`,
    });
    if (res.status === 429) throttled = res;
  }
  t.check(
    "quá 10 bình luận mỗi phút: 429",
    throttled?.status === 429,
    throttled ? show(throttled) : "không bị chặn",
  );
  await db.query(
    "delete from comment_replies where comment_id in (select id from comments where commentable_id=$1)",
    [postKey],
  );
  await db.query("delete from comments where commentable_id=$1", [postKey]);
  /* ---------- 1m. Popup cấu hình ---------- */
  t.section("1m. Popup: tiêu đề, nút, chế độ hiển thị, tần suất");
  const popupKeys = [
    "POPUP_ENABLED",
    "POPUP_TITLE",
    "POPUP_BUTTON_TEXT",
    "POPUP_BUTTON_URL",
    "POPUP_BUTTON_TARGET",
    "POPUP_DISPLAY_MODE",
    "POPUP_DELAY_SECONDS",
    "POPUP_SCROLL_PERCENT",
    "POPUP_FREQUENCY",
  ];
  try {
    const savedPopup = await call("PUT", "/admin/integration-settings", admin.token, {
      values: {
        POPUP_TITLE: "E2E Uu dai",
        POPUP_BUTTON_TEXT: "Xem ngay",
        POPUP_BUTTON_URL: "/khuyen-mai/",
        POPUP_BUTTON_TARGET: "_blank",
        POPUP_DISPLAY_MODE: "delay",
        POPUP_DELAY_SECONDS: "8",
        POPUP_FREQUENCY: "day",
      },
    });
    const cfg = await call("GET", "/public/site-config", null);
    t.check(
      "lưu và công khai cài đặt popup",
      savedPopup.status === 200 &&
        cfg.json?.POPUP_TITLE === "E2E Uu dai" &&
        cfg.json?.POPUP_BUTTON_URL === "/khuyen-mai/" &&
        cfg.json?.POPUP_DISPLAY_MODE === "delay" &&
        cfg.json?.POPUP_DELAY_SECONDS === "8" &&
        cfg.json?.POPUP_FREQUENCY === "day",
      show(cfg).slice(0, 250),
    );
    const badMode = await call("PUT", "/admin/integration-settings", admin.token, {
      values: { POPUP_DISPLAY_MODE: "bat-ky" },
    });
    t.check(
      "chế độ hiển thị ngoài danh sách bị từ chối 422",
      badMode.status === 422,
      show(badMode),
    );
    const badDelay = await call("PUT", "/admin/integration-settings", admin.token, {
      values: { POPUP_DELAY_SECONDS: "999" },
    });
    t.check("thời gian trễ quá 300 giây bị từ chối 422", badDelay.status === 422, show(badDelay));
    const badPct = await call("PUT", "/admin/integration-settings", admin.token, {
      values: { POPUP_SCROLL_PERCENT: "0" },
    });
    t.check("phần trăm cuộn 0 bị từ chối 422", badPct.status === 422, show(badPct));
    const badUrl = await call("PUT", "/admin/integration-settings", admin.token, {
      values: { POPUP_BUTTON_URL: "javascript:alert(1)" },
    });
    t.check("đường dẫn nút javascript: bị từ chối 422", badUrl.status === 422, show(badUrl));
    const badFreq = await call("PUT", "/admin/integration-settings", admin.token, {
      values: { POPUP_FREQUENCY: "moi-giay" },
    });
    t.check("tần suất ngoài danh sách bị từ chối 422", badFreq.status === 422, show(badFreq));
  } finally {
    await call("PUT", "/admin/integration-settings", admin.token, {
      values: Object.fromEntries(popupKeys.map((key) => [key, ""])),
    });
  }
  /* ---------- 1n. OTP: phiên đăng ký 30 phút, giới hạn gửi lại ---------- */
  t.section("1n. OTP: phiên đăng ký hiệu lực 30 phút, chờ 60 giây giữa hai lần gửi");
  const otpPhone = `09180${stamp.slice(-5)}`;
  const otp1 = await call("POST", "/auth/customers/otp", null, { phone: otpPhone });
  const otpAgain = await call("POST", "/auth/customers/otp", null, { phone: otpPhone });
  t.check(
    "gửi mã lần đầu được, gửi lại ngay bị 429",
    otp1.status < 300 && otpAgain.status === 429,
    `${otp1.status}/${otpAgain.status} ${show(otpAgain).slice(0, 120)}`,
  );
  const otpVerify = await call("POST", "/auth/customers/otp/verify", null, {
    phone: otpPhone,
    code: "123456",
  });
  const regToken = otpVerify.json?.registrationToken;
  const regPayload = regToken
    ? JSON.parse(Buffer.from(regToken.split(".")[1], "base64url").toString())
    : null;
  t.check(
    "mã đăng ký có hiệu lực 30 phút",
    regPayload !== null && regPayload.exp - regPayload.iat === 30 * 60,
    JSON.stringify(regPayload),
  );
  /* ---------- 1o. Thẻ hạng thành viên và tiến độ ---------- */
  t.section("1o. Thẻ hạng thành viên: hạng hiện tại và còn bao nhiêu để lên hạng kế tiếp");
  const tiers = (
    await db.query(
      "select id, name, min_spending from membership_tiers order by min_spending asc, id asc",
    )
  ).rows.map((row) => ({ id: row.id, name: row.name, min: Number(row.min_spending) }));
  if (tiers.length >= 2) {
    const spendNow = Math.max(
      1,
      Math.floor((tiers[1].min + (tiers[2]?.min ?? tiers[1].min + 2_000_000)) / 2),
    );
    const current = [...tiers].reverse().find((tier) => tier.min <= spendNow) ?? null;
    const nextTier = tiers.find((tier) => tier.min > Math.max(spendNow, current?.min ?? 0)) ?? null;
    await db.query("update customers set total_spending=$1, membership_tier_id=$2 where id=$3", [
      spendNow,
      current?.id ?? null,
      A.id,
    ]);
    const wallet = await call("GET", "/court-my-points", A.token);
    const mem = wallet.json?.membership;
    t.check(
      "ví điểm trả hạng hiện tại và tổng chi tiêu",
      wallet.status === 200 &&
        mem?.tier?.name === (current?.name ?? undefined) &&
        mem?.totalSpending === spendNow,
      show(wallet).slice(0, 300),
    );
    t.check(
      "tiến độ: hạng kế tiếp và số tiền còn thiếu đúng",
      nextTier
        ? mem?.next?.name === nextTier.name && mem?.next?.remaining === nextTier.min - spendNow
        : mem?.next === null,
      JSON.stringify(mem?.next),
    );
    const top = tiers[tiers.length - 1];
    await db.query("update customers set total_spending=$1, membership_tier_id=$2 where id=$3", [
      top.min + 1,
      top.id,
      A.id,
    ]);
    const topWallet = await call("GET", "/court-my-points", A.token);
    t.check(
      "hạng cao nhất: không còn hạng kế tiếp",
      topWallet.json?.membership?.tier?.name === top.name &&
        topWallet.json?.membership?.next === null,
      JSON.stringify(topWallet.json?.membership),
    );
  } else {
    t.check(
      "cần ít nhất 2 hạng thành viên để thử tiến độ",
      false,
      "chưa có hạng nào trong database",
    );
  }

  /* ---------- 1p. Số điện thoại của tài khoản đã xoá không đăng ký lại được ---------- */
  t.section("1p. Tài khoản đã xoá: số điện thoại bị chặn đăng ký lại");
  const delPhone = `09181${stamp.slice(-5)}`;
  const delCustomer = await registerCustomer(delPhone, "E2E Khach xoa");
  t.check("tạo khách để xoá", Boolean(delCustomer.token), delCustomer.error);
  if (delCustomer.token) {
    const removed = await call("DELETE", "/auth/customers/account", delCustomer.token);
    t.check("khách tự xoá tài khoản", removed.status < 300, show(removed));
    const phoneKept = (
      await db.query("select phone, deleted_at from customers where id=$1", [delCustomer.id])
    ).rows[0];
    t.check(
      "dòng đã xoá giữ nguyên số điện thoại",
      phoneKept?.phone === delPhone && phoneKept?.deleted_at !== null,
      JSON.stringify(phoneKept),
    );
    const again = await call("POST", "/auth/customers/otp/verify", null, {
      phone: delPhone,
      code: "123456",
    });
    t.check(
      "xác minh lại số đã xoá: 403 account_deleted, không cấp phiên đăng ký",
      again.status === 403 &&
        again.json?.code === "account_deleted" &&
        !again.json?.registrationToken,
      show(again),
    );
    const adminRecreate = await call("POST", "/admin/customer-accounts", admin.token, {
      phone: delPhone,
      fullName: "E2E Tao lai",
    });
    t.check(
      "admin tạo lại khách với số đã xoá: 409 phone_deleted",
      adminRecreate.status === 409 && adminRecreate.json?.code === "phone_deleted",
      show(adminRecreate),
    );
    await db.query("delete from customers where phone=$1", [delPhone]).catch(() => undefined);
  }
  /* ---------- 1q. Doanh thu gồm gói nhiều buổi đã bán ---------- */
  t.section("1q. Báo cáo doanh thu: gói nhiều buổi đã bán được cộng vào");
  const revBefore = await call("GET", "/admin/court-reports/revenue?range=7d", admin.token);
  const rowBefore = revBefore.json?.courts?.find((c) => c.courtId === COURT);
  const packageCode = `E2EPK${stamp}`;
  await db.query(
    "insert into court_package_orders(code, court_id, buyer_name, buyer_phone, name, sessions_count, amount, status, expires_at, paid_at) values($1,$2,'E2E Mua goi',$3,'E2E Goi 5 buoi',5,500000,'paid', now() + interval '30 day', now())",
    [packageCode, COURT, phoneA],
  );
  const revAfter = await call("GET", "/admin/court-reports/revenue?range=7d", admin.token);
  const rowAfter = revAfter.json?.courts?.find((c) => c.courtId === COURT);
  t.check(
    "doanh thu của sân tăng đúng số tiền gói đã bán, đếm thêm 1 lượt bán",
    rowAfter?.revenue === (rowBefore?.revenue ?? 0) + 500000 &&
      rowAfter?.salesCount === (rowBefore?.salesCount ?? 0) + 1 &&
      rowAfter?.packageRevenue === (rowBefore?.packageRevenue ?? 0) + 500000,
    `${JSON.stringify(rowBefore)} -> ${JSON.stringify(rowAfter)}`,
  );
  t.check(
    "tổng doanh thu và phần bán gói khớp từng sân",
    revAfter.json?.total?.revenue === (revBefore.json?.total?.revenue ?? 0) + 500000 &&
      revAfter.json?.total?.packageRevenue ===
        (revBefore.json?.total?.packageRevenue ?? 0) + 500000,
    JSON.stringify(revAfter.json?.total),
  );
  await db.query("update court_package_orders set status='pending' where code=$1", [packageCode]);
  const revPending = await call("GET", "/admin/court-reports/revenue?range=7d", admin.token);
  t.check(
    "gói chưa thanh toán không được tính",
    revPending.json?.total?.revenue === revBefore.json?.total?.revenue,
    JSON.stringify(revPending.json?.total),
  );
  await db.query("delete from court_package_orders where code=$1", [packageCode]);

  /* ---------- 1r. Nhắc sắp hết giờ chơi và đã hết giờ ---------- */
  t.section("1r. Nhắc sắp hết giờ sân (còn 15 phút) và đã hết giờ sân");
  const vnNow = new Date(Date.now() + 7 * 3600_000);
  const vnDay = vnNow.toISOString().slice(0, 10);
  const vnMinute = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
  const target = (
    await db.query(
      `select b.id, b.code, s.id slot_id from court_bookings b
         join court_booking_slots s on s.booking_id = b.id and s.status = 'active'
        where b.buyer_phone = $1 order by b.id desc limit 1`,
      [phoneA],
    )
  ).rows[0];
  if (!target || vnMinute < 40 || vnMinute > 1380) {
    console.log("  bỏ qua: không có đơn của khách A hoặc đang quá gần nửa đêm");
  } else {
    const kindsOf = async () =>
      (
        await db.query("select kind from court_booking_notifications where booking_id = $1", [
          target.id,
        ])
      ).rows.map((row) => row.kind);
    const waitKind = async (kind) => {
      for (let i = 0; i < 20; i++) {
        if ((await kindsOf()).includes(kind)) return true;
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
      return false;
    };
    // Đơn đã thanh toán, khung giờ kết thúc sau 10 phút nữa
    await db.query(
      "update court_bookings set status = 'confirmed', no_show_at = null where id = $1",
      [target.id],
    );
    await db.query(
      "update court_booking_slots set slot_date = $2, start_minute = $3, end_minute = $4 where id = $1",
      [target.slot_id, vnDay, vnMinute - 50, vnMinute + 10],
    );
    t.check(
      'còn 10 phút là hết giờ: khách nhận "Sắp hết giờ sân" (ending_soon)',
      await waitKind("ending_soon"),
      (await kindsOf()).join(","),
    );
    // Giờ kết thúc vừa qua 1 phút
    await db.query(
      "update court_booking_slots set end_minute = $2, start_minute = $3 where id = $1",
      [target.slot_id, vnMinute - 1, vnMinute - 61],
    );
    t.check(
      'vừa hết giờ: khách nhận "Đã hết giờ sân" (ended)',
      await waitKind("ended"),
      (await kindsOf()).join(","),
    );
    const feed = await call("GET", "/court-notifications", A.token);
    t.check(
      "hai thông báo hiện trong danh sách thông báo của khách",
      JSON.stringify(feed.json ?? "").includes("Sắp hết giờ sân") &&
        JSON.stringify(feed.json ?? "").includes("Đã hết giờ sân"),
      show(feed).slice(0, 300),
    );
  }

  /* ---------- 1t. Thông báo khi chủ sân trả lời đánh giá ---------- */
  t.section("1t. Chủ sân trả lời đánh giá: khách nhận thông báo kèm nội dung phản hồi");
  const ratingCustomer = (await db.query("select id from customers where phone = $1", [phoneA]))
    .rows[0];
  const ratingRow = (
    await db.query(
      `insert into court_ratings(customer_id, court_id, star, comment, is_hidden, created_at, updated_at)
       values($1, $2, 4, 'Sân đẹp, nhân viên thân thiện', false, now(), now()) returning id`,
      [ratingCustomer.id, COURT],
    )
  ).rows[0];
  const replyText = "Cảm ơn bạn đã ủng hộ, hẹn gặp lại bạn ở những buổi chơi tới!";
  const ratingReplied = await call(
    "POST",
    `/admin/court-ratings/${ratingRow.id}/reply`,
    admin.token,
    {
      reply: replyText,
    },
  );
  t.check(
    "chủ sân trả lời đánh giá: thành công",
    [200, 201].includes(ratingReplied.status),
    show(ratingReplied).slice(0, 200),
  );
  const ratingFeed = JSON.stringify(
    (await call("GET", "/court-notifications", A.token)).json ?? "",
  );
  t.check(
    'khách nhận "Chủ sân đã trả lời đánh giá của bạn" kèm nội dung phản hồi',
    ratingFeed.includes("Chủ sân đã trả lời đánh giá của bạn") &&
      ratingFeed.includes("Cảm ơn bạn đã ủng hộ"),
    ratingFeed.slice(0, 300),
  );
  await db.query("delete from court_ratings where id = $1", [ratingRow.id]);

  /* ---------- 1u. Thông báo nhóm và chat ---------- */
  t.section("1u. Nhóm: xin vào, duyệt, tin nhắn nhóm; chat: admin trả lời khách");
  const feedOf = async (token) =>
    JSON.stringify((await call("GET", "/court-notifications", token)).json ?? "");
  const team = await call("POST", "/teams", A.token, {
    name: `E2E Doi bong ${stamp}`,
    description: "Nhóm đá giao hữu cuối tuần",
  });
  t.check(
    "khách A tạo nhóm: thành công",
    [200, 201].includes(team.status),
    show(team).slice(0, 200),
  );
  const teamCode = team.json?.code;
  const joinReq = await call("POST", `/teams/${teamCode}/join`, B.token);
  t.check("khách B xin vào nhóm: thành công", [200, 201].includes(joinReq.status), show(joinReq));
  t.check(
    'trưởng nhóm nhận "Có người xin vào nhóm"',
    (await feedOf(A.token)).includes("Có người xin vào nhóm"),
  );
  const memberRow = (
    await db.query(
      `select m.id from team_members m join teams t on t.id = m.team_id where t.code = $1 and m.status = 'pending'`,
      [teamCode],
    )
  ).rows[0];
  const decided = await call(
    "POST",
    `/teams/${teamCode}/members/${memberRow?.id}/decide`,
    A.token,
    {
      decision: "approved",
    },
  );
  t.check("trưởng nhóm duyệt: thành công", [200, 201].includes(decided.status), show(decided));
  t.check('khách B nhận "Đã vào nhóm"', (await feedOf(B.token)).includes("Đã vào nhóm"));
  const teamMsg = await call("POST", `/teams/${teamCode}/messages`, B.token, {
    body: "Chiều thứ bảy mình đá sân 7 nhé mọi người",
  });
  t.check(
    "khách B nhắn vào nhóm: thành công",
    [200, 201].includes(teamMsg.status),
    show(teamMsg).slice(0, 200),
  );
  const leaderFeed = await feedOf(A.token);
  t.check(
    "trưởng nhóm nhận tin nhắn nhóm (tiêu đề tên nhóm và người gửi)",
    leaderFeed.includes(`E2E Doi bong ${stamp}: E2E Khach B`) &&
      leaderFeed.includes("Chiều thứ bảy"),
    leaderFeed.slice(0, 200),
  );
  const chatIn = await call("POST", "/chat/messages", A.token, {
    body: "Cho mình hỏi giờ mở cửa của sân ạ",
  });
  t.check(
    "khách A nhắn chat: thành công",
    [200, 201].includes(chatIn.status),
    show(chatIn).slice(0, 200),
  );
  const convs = await call("GET", "/admin/customer-chat", admin.token);
  const conv = (convs.json?.items ?? []).find((item) => item.customer?.phone === phoneA);
  const chatOut = await call("POST", `/admin/customer-chat/${conv?.id}/messages`, admin.token, {
    body: "Chào bạn, sân mở cửa từ 5h đến 22h mỗi ngày ạ.",
  });
  t.check(
    "admin trả lời chat: thành công",
    [200, 201].includes(chatOut.status),
    show(chatOut).slice(0, 200),
  );
  t.check(
    'khách A nhận "Tin nhắn từ Quản trị viên" kèm nội dung',
    (await feedOf(A.token)).includes("Tin nhắn từ Quản trị viên") &&
      (await feedOf(A.token)).includes("sân mở cửa từ 5h"),
  );

  /* ---------- 1v. Khôi phục khách đã xoá ---------- */
  t.section('1v. Khách đã xoá: lọc "đã xoá", khôi phục, số điện thoại vẫn không bị trùng');
  const restorePhone = `09177${stamp.slice(-5)}`;
  const madeCustomer = await call("POST", "/admin/customer-accounts", admin.token, {
    fullName: "E2E Khach Khoi Phuc",
    phone: restorePhone,
  });
  const restoreId = madeCustomer.json?.id;
  t.check(
    "admin tạo khách: thành công",
    [200, 201].includes(madeCustomer.status),
    show(madeCustomer).slice(0, 200),
  );
  const removed = await call("DELETE", `/admin/customer-accounts/${restoreId}`, admin.token);
  t.check("xoá khách (xoá mềm): thành công", removed.status === 200, show(removed));
  const activeList = await call("GET", `/admin/customer-accounts?q=${restorePhone}`, admin.token);
  const trashedList = await call(
    "GET",
    `/admin/customer-accounts?q=${restorePhone}&trashed=only`,
    admin.token,
  );
  t.check(
    'danh sách thường không thấy khách đã xoá; lọc "chỉ đã xoá" thấy kèm deletedAt và đếm số đã xoá',
    (activeList.json?.items ?? []).length === 0 &&
      (trashedList.json?.items ?? []).length === 1 &&
      trashedList.json.items[0].deletedAt !== null &&
      trashedList.json.counts.deleted >= 1,
    `${(activeList.json?.items ?? []).length}/${JSON.stringify(trashedList.json?.items?.[0])}`,
  );
  const recreate = await call("POST", "/admin/customer-accounts", admin.token, {
    fullName: "E2E Khach Trung",
    phone: restorePhone,
  });
  t.check(
    "tạo lại bằng số của khách đã xoá vẫn bị chặn (409)",
    recreate.status === 409,
    show(recreate),
  );
  const restoreNone = await call(
    "POST",
    `/admin/customer-accounts/${A.id ?? restoreId}/restore`,
    admin.token,
  );
  t.check(
    "khôi phục khách không ở trạng thái đã xoá: 404",
    restoreNone.status === 404 || restoreNone.status === 400,
    show(restoreNone),
  );
  const restored = await call("POST", `/admin/customer-accounts/${restoreId}/restore`, admin.token);
  t.check(
    "khôi phục khách đã xoá: thành công, trả lại hồ sơ",
    [200, 201].includes(restored.status) && restored.json?.phone === restorePhone,
    show(restored).slice(0, 200),
  );
  const backList = await call("GET", `/admin/customer-accounts?q=${restorePhone}`, admin.token);
  const stillTrashed = await call(
    "GET",
    `/admin/customer-accounts?q=${restorePhone}&trashed=only`,
    admin.token,
  );
  t.check(
    "sau khôi phục khách hiện lại ở danh sách thường, không còn ở bộ lọc đã xoá",
    (backList.json?.items ?? []).length === 1 && (stillTrashed.json?.items ?? []).length === 0,
    `${(backList.json?.items ?? []).length}/${(stillTrashed.json?.items ?? []).length}`,
  );
  await db.query("delete from customers where phone = $1", [restorePhone]);

  /* ---------- 1w. Gói đã bán: sửa tay, lịch sử dùng, lọc kênh bán ---------- */
  t.section("1w. Gói đã bán: sửa tay (tên, SĐT, số buổi, hạn), lịch sử dùng, lọc theo kênh bán");
  const soldPlanRow = await call("POST", "/admin/court-packages/plans", admin.token, {
    courtId: COURT,
    name: `E2E Goi sua tay ${stamp}`,
    sessionsCount: 5,
    price: 500000,
    validityDays: 90,
    isActive: true,
    unitIds: [],
  });
  const soldRow = await call("POST", "/admin/court-packages/sell", admin.token, {
    planId: soldPlanRow.json?.id,
    buyerName: "E2E Khach Sua Goi",
    buyerPhone: `09178${stamp.slice(-5)}`,
  });
  t.check(
    "bán gói tay cho khách: thành công",
    [200, 201].includes(soldRow.status),
    show(soldRow).slice(0, 200),
  );
  const soldId = soldRow.json?.id;
  const soldNewExpiry = new Date(Date.now() + 200 * 86_400_000).toISOString();
  const soldEdited = await call("PATCH", `/admin/court-packages/sold/${soldId}`, admin.token, {
    buyerName: "E2E Khach Da Sua",
    buyerPhone: `0978${stamp.slice(-6)}`,
    sessionsRemaining: 4,
    expiresAt: soldNewExpiry,
  });
  t.check(
    "sửa tên, số điện thoại, số buổi còn lại (bù lên 4 trên tổng 5), hạn dùng",
    soldEdited.status === 200 &&
      soldEdited.json?.buyerName === "E2E Khach Da Sua" &&
      soldEdited.json?.sessionsRemaining === 4 &&
      soldEdited.json?.sessionsTotal === 5 &&
      soldEdited.json?.expiresAt === soldNewExpiry,
    show(soldEdited).slice(0, 250),
  );
  const soldNoExpiry = await call("PATCH", `/admin/court-packages/sold/${soldId}`, admin.token, {
    buyerName: "E2E Khach Da Sua",
    buyerPhone: `0978${stamp.slice(-6)}`,
    sessionsRemaining: 3,
    expiresAt: null,
  });
  t.check(
    "bỏ hạn dùng (không hết hạn) và trừ tay còn 3 buổi",
    soldNoExpiry.json?.expiresAt === null && soldNoExpiry.json?.sessionsRemaining === 3,
    show(soldNoExpiry).slice(0, 200),
  );
  const soldBadPhone = await call("PATCH", `/admin/court-packages/sold/${soldId}`, admin.token, {
    buyerName: "x",
    buyerPhone: "123",
    sessionsRemaining: 1,
    expiresAt: null,
  });
  const soldNegative = await call("PATCH", `/admin/court-packages/sold/${soldId}`, admin.token, {
    buyerName: "x",
    buyerPhone: `0978${stamp.slice(-6)}`,
    sessionsRemaining: -1,
    expiresAt: null,
  });
  const soldOver = await call("PATCH", `/admin/court-packages/sold/${soldId}`, admin.token, {
    buyerName: "x",
    buyerPhone: `0978${stamp.slice(-6)}`,
    sessionsRemaining: 6,
    expiresAt: null,
  });
  t.check(
    "số buổi còn lại vượt tổng số buổi của gói: 422",
    soldOver.status === 422,
    show(soldOver),
  );
  const soldMissing = await call("PATCH", "/admin/court-packages/sold/999999999", admin.token, {
    buyerName: "x",
    buyerPhone: `0978${stamp.slice(-6)}`,
    sessionsRemaining: 1,
    expiresAt: null,
  });
  t.check(
    "số điện thoại sai 400, số buổi âm 400, gói không tồn tại 404",
    soldBadPhone.status === 400 && soldNegative.status === 400 && soldMissing.status === 404,
    `${soldBadPhone.status}/${soldNegative.status}/${soldMissing.status}`,
  );
  const soldEmptyHistory = await call(
    "GET",
    `/admin/court-packages/sold/${soldId}/redemptions`,
    admin.token,
  );
  t.check(
    "gói chưa dùng: lịch sử rỗng",
    soldEmptyHistory.status === 200 && (soldEmptyHistory.json?.items ?? []).length === 0,
    show(soldEmptyHistory),
  );
  const soldUseBooking = (
    await db.query(
      "select id from court_bookings where buyer_phone = $1 order by id desc limit 1",
      [phoneA],
    )
  ).rows[0];
  if (soldUseBooking) {
    await db.query(
      "insert into court_package_redemptions(package_id, booking_id, redeemed_at) values($1, $2, now())",
      [soldId, soldUseBooking.id],
    );
    const soldHistory = await call(
      "GET",
      `/admin/court-packages/sold/${soldId}/redemptions`,
      admin.token,
    );
    t.check(
      "có lượt dùng: lịch sử hiện mã đơn và chưa hoàn",
      soldHistory.status === 200 &&
        soldHistory.json?.items?.length === 1 &&
        typeof soldHistory.json.items[0].bookingCode === "string" &&
        soldHistory.json.items[0].refunded === false,
      show(soldHistory).slice(0, 250),
    );
  }
  const soldAdminChannel = await call(
    "GET",
    `/admin/court-packages/sold?status=all&channel=admin&q=E2E Khach Da Sua`,
    admin.token,
  );
  const soldOnlineChannel = await call(
    "GET",
    `/admin/court-packages/sold?status=all&channel=online&q=E2E Khach Da Sua`,
    admin.token,
  );
  t.check(
    "lọc kênh bán: admin bán tay thấy gói, khách tự mua không thấy",
    (soldAdminChannel.json?.items ?? []).length === 1 &&
      (soldOnlineChannel.json?.items ?? []).length === 0,
    `${(soldAdminChannel.json?.items ?? []).length}/${(soldOnlineChannel.json?.items ?? []).length}`,
  );
  await db.query("delete from court_customer_packages where id = $1", [soldId]);
  await db.query("delete from court_package_plans where id = $1", [soldPlanRow.json?.id]);

  /* ---------- 1x. Bố cục trang chủ do admin kéo thả ---------- */
  t.section("1x. Bố cục trang chủ: thứ tự, ẩn hiện khối, khối không ẩn được, đặt lại mặc định");
  const defaultKeys = [
    "deals",
    "sports",
    "booking_board",
    "venue_grid",
    "vouchers",
    "areas",
    "how_to_book",
    "faq",
  ];
  // Giữ lại bố cục đang có trong database để trả về như cũ sau khi kiểm thử
  savedLayouts = (await db.query("select * from site_layouts")).rows;
  await db.query("delete from site_layouts");
  const layoutAdmin = await call("GET", "/admin/site-layouts/home", admin.token);
  const layoutPublic = await call("GET", "/public/site-layouts/home");
  t.check(
    "chưa cấu hình: danh mục 8 khối, thứ tự mặc định, công khai trả đủ 8 khối đúng thứ tự",
    layoutAdmin.status === 200 &&
      layoutAdmin.json?.catalog?.length === 8 &&
      layoutAdmin.json?.customized === false &&
      JSON.stringify(layoutPublic.json?.sections) === JSON.stringify(defaultKeys),
    `${layoutAdmin.status}/${JSON.stringify(layoutPublic.json)}`,
  );
  const reordered = [
    { key: "faq", enabled: true },
    { key: "deals", enabled: false },
    { key: "sports", enabled: true },
    { key: "booking_board", enabled: true },
    { key: "venue_grid", enabled: true },
    { key: "vouchers", enabled: false },
    { key: "areas", enabled: true },
    { key: "how_to_book", enabled: true },
  ];
  const layoutSave = await call("PUT", "/admin/site-layouts/home", admin.token, {
    sections: reordered,
  });
  const layoutPublic2 = await call("GET", "/public/site-layouts/home");
  t.check(
    "lưu đổi chỗ và ẩn 2 khối: công khai chỉ còn 6 khối đang bật, đúng thứ tự mới",
    [200, 201].includes(layoutSave.status) &&
      layoutSave.json?.customized === true &&
      JSON.stringify(layoutPublic2.json?.sections) ===
        JSON.stringify(["faq", "sports", "booking_board", "venue_grid", "areas", "how_to_book"]),
    `${layoutSave.status}/${JSON.stringify(layoutPublic2.json)}`,
  );
  const hideLocked = await call("PUT", "/admin/site-layouts/home", admin.token, {
    sections: reordered.map((item) => (item.key === "sports" ? { ...item, enabled: false } : item)),
  });
  const duplicated = await call("PUT", "/admin/site-layouts/home", admin.token, {
    sections: reordered.map((item, index) => (index === 1 ? { ...item, key: "faq" } : item)),
  });
  const unknownKey = await call("PUT", "/admin/site-layouts/home", admin.token, {
    sections: reordered.map((item, index) => (index === 0 ? { ...item, key: "khong-co" } : item)),
  });
  const tooFew = await call("PUT", "/admin/site-layouts/home", admin.token, {
    sections: reordered.slice(0, 3),
  });
  t.check(
    "ẩn khối chứa tiêu đề chính 422; trùng khối, khối lạ, thiếu khối đều 400",
    hideLocked.status === 422 &&
      duplicated.status === 400 &&
      unknownKey.status === 400 &&
      tooFew.status === 400,
    `${hideLocked.status}/${duplicated.status}/${unknownKey.status}/${tooFew.status}`,
  );
  const layoutAfterBad = await call("GET", "/public/site-layouts/home");
  t.check(
    "các lần lưu sai không làm đổi bố cục đã lưu",
    JSON.stringify(layoutAfterBad.json?.sections) === JSON.stringify(layoutPublic2.json?.sections),
    JSON.stringify(layoutAfterBad.json),
  );
  const layoutCustomer = await call("GET", "/admin/site-layouts/home", A.token);
  const layoutPutCustomer = await call("PUT", "/admin/site-layouts/home", A.token, {
    sections: reordered,
  });
  t.check(
    "khách không xem hay sửa được bố cục qua API admin (403)",
    layoutCustomer.status === 403 && layoutPutCustomer.status === 403,
    `${layoutCustomer.status}/${layoutPutCustomer.status}`,
  );
  const layoutReset = await call("DELETE", "/admin/site-layouts/home", admin.token);
  const layoutPublic3 = await call("GET", "/public/site-layouts/home");
  t.check(
    "đặt lại mặc định: công khai trở về đủ 8 khối theo thứ tự gốc",
    [200, 204].includes(layoutReset.status) &&
      layoutReset.json?.customized === false &&
      JSON.stringify(layoutPublic3.json?.sections) === JSON.stringify(defaultKeys),
    `${layoutReset.status}/${JSON.stringify(layoutPublic3.json)}`,
  );

  /* ---------- 1y. Bố cục các trang khác ---------- */
  t.section("1y. Bố cục các trang ngoài trang chủ");
  const otherPages = [
    ["court_detail", 10, "booking", "gallery"],
    ["partner_signup", 5, "hero", "plans"],
    ["how_to_book", 3, "steps", "faq"],
    ["about", 3, "points", "owners"],
    ["contact", 2, "channels", "form"],
    ["areas", 2, "provinces", "wards"],
    ["map", 5, "list", "satellite"],
  ];
  for (const [page, count, locked, optional] of otherPages) {
    const info = await call("GET", `/admin/site-layouts/${page}`, admin.token);
    const all = info.json?.sections ?? [];
    const reversed = [...all].reverse().map((item) => ({
      ...item,
      enabled: item.key !== optional,
    }));
    const saved = await call("PUT", `/admin/site-layouts/${page}`, admin.token, {
      sections: reversed,
    });
    const shown = await call("GET", `/public/site-layouts/${page}`);
    t.check(
      `${page}: đủ ${count} khối, đảo thứ tự và ẩn "${optional}" thì công khai đổi theo`,
      all.length === count &&
        [200, 201].includes(saved.status) &&
        JSON.stringify(shown.json?.sections) ===
          JSON.stringify(reversed.filter((item) => item.enabled).map((item) => item.key)),
      `${info.status}/${saved.status}/${JSON.stringify(shown.json)}`,
    );
    const hidden = await call("PUT", `/admin/site-layouts/${page}`, admin.token, {
      sections: all.map((item) => (item.key === locked ? { ...item, enabled: false } : item)),
    });
    t.check(
      `${page}: không ẩn được khối bắt buộc "${locked}" (422)`,
      hidden.status === 422,
      show(hidden),
    );
    const back = await call("DELETE", `/admin/site-layouts/${page}`, admin.token);
    t.check(`${page}: đặt lại mặc định`, back.json?.customized === false, show(back).slice(0, 150));
  }
  const homeStill = await call("GET", "/public/site-layouts/home");
  t.check(
    "sắp xếp trang khác không đổi bố cục trang chủ",
    JSON.stringify(homeStill.json?.sections) === JSON.stringify(defaultKeys),
    JSON.stringify(homeStill.json),
  );
  const noPage = await call("GET", "/public/site-layouts/khong-co");
  const noPageAdmin = await call("GET", "/admin/site-layouts/constructor", admin.token);
  t.check(
    "trang không có bố cục: 404",
    noPage.status === 404 && noPageAdmin.status === 404,
    `${noPage.status}/${noPageAdmin.status}`,
  );

  /* ---------- 2. Mã giảm giá ---------- */
  t.section("1z. Tổng quan: kỳ 90 ngày, năm trước, khoảng ngày tùy chọn và xếp hạng sân, khách");
  const rev = (query) => call("GET", `/admin/revenue?${query}`, admin.token);
  const r90 = await rev("range=90d");
  t.check(
    "kỳ 90 ngày: đủ 90 cột ngày, có ngày đầu và cuối",
    r90.status === 200 &&
      r90.json?.bucket === "day" &&
      r90.json?.series?.length === 90 &&
      r90.json?.from === r90.json?.series?.[0]?.date,
    show(r90).slice(0, 300),
  );
  const lastYear = await rev("range=last_year");
  const thisYear = Number(vnDate(0).slice(0, 4));
  t.check(
    "năm trước: 12 cột tháng của năm trước",
    lastYear.status === 200 &&
      lastYear.json?.bucket === "month" &&
      lastYear.json?.series?.length === 12 &&
      lastYear.json?.series?.[0]?.date === `${thisYear - 1}-01`,
    show(lastYear).slice(0, 300),
  );
  const from = vnDate(-9);
  const to = vnDate(0);
  const ten = await rev(`range=custom&from=${from}&to=${to}`);
  t.check(
    "khoảng tùy chọn 10 ngày: 10 cột ngày, ngày đầu và cuối đúng",
    ten.status === 200 &&
      ten.json?.series?.length === 10 &&
      ten.json?.from === from &&
      ten.json?.to === to,
    show(ten).slice(0, 300),
  );
  const oneDay = await rev(`range=custom&from=${to}&to=${to}`);
  t.check(
    "khoảng tùy chọn một ngày chia theo giờ",
    oneDay.status === 200 && oneDay.json?.bucket === "hour" && oneDay.json?.series?.length === 24,
    show(oneDay).slice(0, 200),
  );
  const long = await rev(`range=custom&from=${vnDate(-200)}&to=${to}`);
  t.check(
    "khoảng tùy chọn trên 92 ngày chia theo tháng",
    long.status === 200 && long.json?.bucket === "month" && long.json?.series?.length >= 7,
    show(long).slice(0, 200),
  );
  const noDates = await rev("range=custom");
  const backwards = await rev(`range=custom&from=${to}&to=${from}`);
  const tooLong = await rev(`range=custom&from=${vnDate(-400)}&to=${to}`);
  t.check(
    "khoảng tùy chọn thiếu ngày, ngược hoặc quá 366 ngày bị từ chối (400)",
    noDates.status === 400 && backwards.status === 400 && tooLong.status === 400,
    `${noDates.status}/${backwards.status}/${tooLong.status}`,
  );
  const rank = ten.json;
  t.check(
    "xếp hạng: tối đa 5 sân và 5 khách, giảm dần theo tiền thu",
    Array.isArray(rank?.topCourts) &&
      Array.isArray(rank?.topCustomers) &&
      rank.topCourts.length <= 5 &&
      rank.topCustomers.length <= 5 &&
      rank.topCourts.every((row, i, rows) => i === 0 || rows[i - 1].revenue >= row.revenue) &&
      rank.topCustomers.every((row, i, rows) => i === 0 || rows[i - 1].revenue >= row.revenue),
    JSON.stringify([rank?.topCourts, rank?.topCustomers]).slice(0, 300),
  );
  const rankTotal = (rank?.topCourts ?? []).reduce((sum, row) => sum + row.revenue, 0);
  t.check(
    "xếp hạng sân không vượt tổng doanh thu của kỳ",
    rankTotal <= Math.round(rank?.revenue ?? 0) + 1,
    `${rankTotal} so với ${rank?.revenue}`,
  );
  const report = await call(
    "GET",
    `/admin/court-reports/revenue?range=custom&from=${from}&to=${to}`,
    admin.token,
  );
  t.check(
    "báo cáo nhận cùng khoảng tùy chọn",
    report.status === 200 && report.json?.period?.start === from && report.json?.period?.end === to,
    show(report).slice(0, 200),
  );

  t.section("1z2. Tổng quan: hoa hồng từ đối tác theo tháng");
  const monthNow = vnDate(0).slice(0, 7);
  const summary = await call(
    "GET",
    `/admin/court-settlements/summary?month=${monthNow}`,
    admin.token,
  );
  const sRows = summary.json?.rows ?? [];
  t.check(
    "hoa hồng tháng này: có dòng đối tác, xếp theo hoa hồng giảm dần, tổng khớp từng dòng",
    summary.status === 200 &&
      summary.json?.month === monthNow &&
      sRows.every((row, i) => i === 0 || sRows[i - 1].commission >= row.commission) &&
      summary.json?.totalCommission === sRows.reduce((sum, row) => sum + row.commission, 0) &&
      summary.json?.totalRevenue === sRows.reduce((sum, row) => sum + row.revenue, 0) &&
      sRows.every(
        (row) => row.revenue > 0 && row.commission === Math.round((row.revenue * row.rate) / 100),
      ),
    show(summary).slice(0, 300),
  );
  const summaryDefault = await call("GET", "/admin/court-settlements/summary", admin.token);
  const summaryBad = await call(
    "GET",
    "/admin/court-settlements/summary?month=2026-13",
    admin.token,
  );
  t.check(
    "hoa hồng: bỏ trống tháng thì lấy tháng này, tháng sai bị từ chối (400)",
    summaryDefault.status === 200 &&
      summaryDefault.json?.month === monthNow &&
      summaryBad.status === 400,
    `${summaryDefault.status}/${summaryBad.status}`,
  );
  const summaryCustomer = await call("GET", "/admin/court-settlements/summary");
  t.check(
    "hoa hồng: không đăng nhập bị từ chối (401)",
    summaryCustomer.status === 401,
    String(summaryCustomer.status),
  );

  t.section("2. Mã giảm giá: áp, giới hạn lượt, trả lượt khi đơn hết hạn");
  const coupon = await call("POST", "/admin/court-coupons", admin.token, {
    code,
    name: "E2E ma thu",
    type: "percentage",
    value: 10,
    applyType: "all_courts",
    usageLimit: 1,
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  t.check("admin tạo mã giảm 10%, giới hạn 1 lượt", coupon.status === 201, show(coupon));
  // Trang Khuyến mãi của khách đọc `court_coupons` (trước đây đọc nhầm bảng `coupons` của dự án cũ nên luôn trống)
  const publicList = await call("GET", "/public/promotions");
  const listedMine = (publicList.json ?? []).find((item) => item.code === code);
  t.check(
    "mã vừa tạo hiện ở danh sách khuyến mãi công khai, đúng mức giảm",
    publicList.status === 200 &&
      listedMine?.type === "percentage" &&
      listedMine?.value === 10 &&
      listedMine?.courtName === null,
    show(publicList).slice(0, 200),
  );
  const adminPromos = await call("GET", "/admin/promotions", admin.token);
  const mineAdmin = (adminPromos.json ?? []).find((item) => item.code === code);
  t.check(
    "trang admin Khuyến mãi thấy mã, đang chạy và hiện với khách",
    adminPromos.status === 200 && mineAdmin?.status === "running" && mineAdmin?.listed === true,
    show(adminPromos).slice(0, 200),
  );
  const fixedCoupon = await call("POST", "/admin/court-coupons", admin.token, {
    code: `${code}F`,
    name: "E2E ma tien",
    type: "fixed",
    value: 5000,
    maxDiscount: 1000,
    applyType: "all_courts",
    startAt: new Date(Date.now() - 86_400_000).toISOString(),
    isActive: true,
  });
  t.check(
    "mã giảm theo số tiền không giữ mức giảm tối đa",
    fixedCoupon.status === 201 && fixedCoupon.json?.maxDiscount === null,
    show(fixedCoupon),
  );
  const badImage = await call("POST", "/admin/court-promotions", admin.token, {
    name: "E2E khuyen mai",
    type: "percentage",
    value: 10,
    startAt: new Date().toISOString(),
    endAt: new Date(Date.now() + 86_400_000).toISOString(),
    courtId: COURT,
    imageId: 999999999,
  });
  t.check(
    "khuyến mãi có ảnh không tồn tại bị từ chối 400",
    badImage.status === 400,
    show(badImage),
  );
  const qc = await call("POST", "/court-bookings/quote", A.token, {
    courtId: COURT,
    slots: [slot(2)],
    couponCodes: [code],
  });
  t.check(
    "báo giá có giảm 10%",
    qc.json?.couponDiscount > 0 && qc.json?.coupons?.[0]?.code === code,
    show(qc),
  );
  const wrong = await call("POST", "/court-bookings/quote", A.token, {
    courtId: COURT,
    slots: [slot(2)],
    couponCodes: ["E2EKHONGCO"],
  });
  t.check(
    "mã không tồn tại bị từ chối (4xx)",
    wrong.status >= 400 && wrong.status < 500,
    show(wrong),
  );
  await relax(db);
  const withCoupon = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slot(2)],
    couponCodes: [code],
  });
  t.check("đặt có mã thành công", withCoupon.status === 201, show(withCoupon));
  const used = async () =>
    Number(
      (await db.query("select used_count from court_coupons where code=$1", [code])).rows[0]
        ?.used_count,
    );
  t.check("lượt dùng của mã tăng lên 1", (await used()) === 1, String(await used()));
  const bookingNotice = await call("POST", "/admin/broadcasts/from-bookings", admin.token, {
    bookingIds: [withCoupon.json?.id],
    title: "E2E thong bao theo don",
    body: "E2E noi dung",
  });
  t.check(
    "gửi thông báo theo đơn: đến đúng 1 khách",
    bookingNotice.status === 201 && bookingNotice.json?.sentCount === 1,
    show(bookingNotice),
  );
  const noBooking = await call("POST", "/admin/broadcasts/from-bookings", admin.token, {
    bookingIds: [999999999],
    title: "E2E",
    body: "E2E",
  });
  t.check("đơn không tồn tại: 404", noBooking.status === 404, show(noBooking));
  await db.query("delete from court_broadcasts where title like 'E2E%'");
  const acct = await call(
    "GET",
    `/admin/court-bookings/export?format=accounting&ids=${withCoupon.json?.id}`,
    admin.token,
  );
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  if (acct.json?.xlsx) await book.xlsx.load(Buffer.from(acct.json.xlsx, "base64"));
  const sheet = book.worksheets[0];
  const headerRow = sheet?.getRow(1).values?.slice(1) ?? [];
  const dataRow = sheet?.getRow(2).values?.slice(1) ?? [];
  t.check(
    "xuất kế toán: 13 cột đúng tiêu đề như 365sport",
    acct.status === 200 &&
      headerRow.length === 13 &&
      headerRow[0] === "STT" &&
      headerRow[11] === "Khách thực trả (Sau giảm giá)" &&
      headerRow[12] === "Tình trạng xuất hóa đơn",
    show(acct).slice(0, 200),
  );
  t.check(
    "xuất kế toán: chỉ đơn đã chọn, có tiền, hóa đơn Chưa xuất",
    acct.json?.count === 1 &&
      dataRow[0] === 1 &&
      Number(dataRow[11]) === Number(withCoupon.json?.totalAmount) &&
      dataRow[12] === "Chưa xuất",
    JSON.stringify(dataRow).slice(0, 300),
  );
  const bookingCode = withCoupon.json?.code;
  const listWith = async (filter) =>
    (await call("GET", `/admin/court-bookings?q=${bookingCode}&${filter}`, admin.token)).json
      ?.items ?? [];
  const todayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
  const yesterdayVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(Date.now() - 86_400_000),
  );
  t.check(
    "lọc theo số khung giờ: đơn 1 khung có ở '1', không có ở '2' và '3+'",
    (await listWith("slots=1")).length === 1 &&
      (await listWith("slots=2")).length === 0 &&
      (await listWith("slots=3")).length === 0,
  );
  t.check(
    "lọc theo ngày tạo: có trong hôm nay, không có khi chỉ đến hôm qua",
    (await listWith(`createdFrom=${todayVn}&createdTo=${todayVn}`)).length === 1 &&
      (await listWith(`createdTo=${yesterdayVn}`)).length === 0,
  );
  t.check(
    "lọc theo phương thức và dịch vụ: đơn chưa thu, chưa có dịch vụ thì không khớp",
    (await listWith("method=cash")).length === 0 &&
      (await listWith("method=bank_transfer")).length === 0 &&
      (await listWith("hasServices=1")).length === 0,
  );
  const badIds = await call(
    "GET",
    "/admin/court-bookings/export?format=accounting&ids=abc",
    admin.token,
  );
  t.check("danh sách đơn chọn sai dạng bị từ chối 400", badIds.status === 400, show(badIds));
  const qsecond = await call("POST", "/court-bookings/quote", B.token, {
    courtId: COURT,
    slots: [slot(3)],
    couponCodes: [code],
  });
  t.check(
    "hết lượt: khách khác không dùng được mã",
    qsecond.status >= 400 && qsecond.status < 500,
    show(qsecond),
  );
  await db.query("update court_bookings set expires_at = now() - interval '1 minute' where id=$1", [
    withCoupon.json?.id,
  ]);
  await call("GET", "/court-bookings?page=1&limit=1", A.token);
  t.check(
    "đơn quá hạn tự huỷ",
    (await call("GET", `/court-bookings/${withCoupon.json?.code}`, A.token)).json?.status ===
      "cancelled",
  );
  t.check("lượt dùng của mã được trả lại (về 0)", (await used()) === 0, String(await used()));
  const again = await call("POST", "/court-bookings/quote", B.token, {
    courtId: COURT,
    slots: [slot(3)],
    couponCodes: [code],
  });
  t.check(
    "sau khi trả lượt, khách khác dùng được mã",
    again.status === 201 && again.json?.couponDiscount > 0,
    show(again),
  );

  /* ---------- 3. Gói nhiều buổi ---------- */
  t.section("3. Gói nhiều buổi");
  const plan = await call("POST", "/admin/court-packages/plans", admin.token, {
    courtId: COURT,
    unitIds: [],
    name: "E2E Goi 2 buoi",
    sessionsCount: 2,
    price: 100000,
    validityDays: 30,
    isActive: true,
  });
  t.check("admin tạo gói 2 buổi", plan.status === 201, show(plan));
  const sold = await call("POST", "/admin/court-packages/sell", admin.token, {
    planId: plan.json?.id,
    customerId: A.id,
  });
  t.check("admin bán gói cho khách A", sold.status === 201, show(sold));
  const mine = await call("GET", "/court-my-packages", A.token);
  const pack = (mine.json?.items ?? []).find((p) => p.name === "E2E Goi 2 buoi");
  t.check("khách A thấy gói, còn 2 buổi", pack?.sessionsRemaining === 2, show(mine).slice(0, 200));
  const qp = await call("POST", "/court-bookings/quote", A.token, {
    courtId: COURT,
    slots: [slot(4)],
    customerPackageId: pack?.id,
  });
  t.check(
    "báo giá dùng gói: 1 buổi trong gói, tổng 0",
    qp.json?.packageSessions === 1 && qp.json?.total === 0,
    show(qp),
  );
  await relax(db);
  const viaPack = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slot(4)],
    customerPackageId: pack?.id,
  });
  t.check(
    "đặt bằng gói: xác nhận ngay, không phải trả tiền",
    viaPack.status === 201 &&
      viaPack.json?.status === "confirmed" &&
      viaPack.json?.totalAmount === 0,
    show(viaPack),
  );
  const left1 = (await call("GET", "/court-my-packages", A.token)).json?.items?.find(
    (p) => p.id === pack?.id,
  );
  t.check("gói còn 1 buổi", left1?.sessionsRemaining === 1, JSON.stringify(left1));
  await relax(db);
  const mixed = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slot(5), slot(6)],
    customerPackageId: pack?.id,
  });
  t.check(
    "đặt 2 khung với gói còn 1 buổi: trả tiền phần vượt",
    mixed.status === 201 &&
      mixed.json?.totalAmount > 0 &&
      mixed.json?.totalAmount < cells[5].price + cells[6].price,
    show(mixed),
  );
  const left0 = (await call("GET", "/court-my-packages", A.token)).json?.items?.find(
    (p) => p.id === pack?.id,
  );
  t.check("gói hết buổi", left0?.sessionsRemaining === 0, JSON.stringify(left0));
  await relax(db);
  const empty = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slot(7)],
    customerPackageId: pack?.id,
  });
  t.check(
    "gói hết buổi không dùng được nữa (4xx)",
    empty.status >= 400 && empty.status < 500,
    show(empty),
  );
  const stolen = await call("POST", "/court-bookings/quote", B.token, {
    courtId: COURT,
    slots: [slot(7)],
    customerPackageId: pack?.id,
  });
  t.check(
    "khách B không dùng được gói của khách A (4xx)",
    stolen.status >= 400 && stolen.status < 500,
    show(stolen),
  );

  /* ---------- 4. Huấn luyện viên ---------- */
  t.section("4. Huấn luyện viên: giá và trùng giờ");
  // Giới hạn 3 đơn chờ theo IP: cho các đơn chờ ở trên hết hạn (và nhả khung giờ) trước khi đặt tiếp
  await db.query(
    "update court_bookings set expires_at = now() - interval '1 minute' where buyer_name like 'E2E %' and status = 'pending'",
  );
  await call("GET", "/court-bookings?page=1&limit=1", A.token);
  const coach = await call("POST", "/admin/coaches", admin.token, {
    courtId: COURT,
    name: "E2E Huan Luyen Vien",
    hourlyRate: 200000,
    yearsExperience: 3,
    isActive: true,
  });
  t.check("admin tạo huấn luyện viên 200.000 đ/giờ", coach.status === 201, show(coach));
  const list = await call("GET", `/coaches?courtId=${COURT}`);
  t.check(
    "danh sách công khai có huấn luyện viên mới",
    (list.json?.items ?? list.json ?? []).some?.((c) => c.id === coach.json?.id),
    show(list).slice(0, 160),
  );
  const cellA = cells[2];
  const cellB = cells[3];
  const qh = await call("POST", "/court-bookings/quote", B.token, {
    courtId: COURT,
    slots: [slot(2)],
    coachId: coach.json?.id,
  });
  const hours = (cellA.end - cellA.start) / 60;
  t.check(
    "báo giá: tiền huấn luyện viên = giá giờ × số giờ",
    qh.json?.coachTotal === 200000 * hours,
    show(qh),
  );
  await relax(db);
  const withCoach = await call("POST", "/court-bookings", B.token, {
    courtId: COURT,
    slots: [slot(2)],
    coachId: coach.json?.id,
  });
  t.check("đặt kèm huấn luyện viên thành công", withCoach.status === 201, show(withCoach));
  const row = await db.query("select extra_amount from court_bookings where id=$1", [
    withCoach.json?.id,
  ]);
  t.check(
    "đơn ghi tiền huấn luyện viên vào khoản phát sinh",
    Number(row.rows[0]?.extra_amount) === 200000 * hours,
    JSON.stringify(row.rows[0]),
  );
  const otherCell = other?.cells.find((c) => c.start === cellA.start && c.end === cellA.end);
  if (otherCell) {
    await relax(db);
    const clash = await call("POST", "/court-bookings", A.token, {
      courtId: COURT,
      slots: [slotOf(other.id, day, otherCell)],
      coachId: coach.json?.id,
    });
    t.check(
      "cùng giờ, sân chơi khác, cùng huấn luyện viên: bị 409 coach_busy",
      clash.status === 409 && clash.json?.code === "coach_busy",
      show(clash),
    );
    await relax(db);
    const noCoach = await call("POST", "/court-bookings", A.token, {
      courtId: COURT,
      slots: [slotOf(other.id, day, otherCell)],
    });
    t.check(
      "không thuê huấn luyện viên thì cùng giờ đó vẫn đặt được sân chơi khác",
      noCoach.status === 201,
      show(noCoach),
    );
  } else {
    console.log(
      "  bỏ qua kiểm tra trùng huấn luyện viên: sân chơi thứ hai không còn trống cùng giờ",
    );
  }
  await relax(db);
  const second = await call("POST", "/court-bookings", A.token, {
    courtId: COURT,
    slots: [slot(3)],
    coachId: coach.json?.id,
  });
  t.check(
    "giờ khác thì thuê được cùng huấn luyện viên",
    second.status === 201 && cellB.start !== cellA.start,
    show(second),
  );
}

try {
  await main();
} catch (error) {
  t.fail(`Dừng giữa chừng: ${error.message}`);
  console.log(`\nLỖI: ${error.message}`);
} finally {
  await db
    .query("delete from notifications where created_at >= $1 and type in ('booking', 'system')", [
      startedAt,
    ])
    .catch(() => {});
  for (const sql of [
    "delete from team_messages where team_id in (select id from teams where name like 'E2E %')",
    "delete from team_members where team_id in (select id from teams where name like 'E2E %')",
    "delete from teams where name like 'E2E %'",
    "delete from chat_messages where conversation_id in (select id from chat_conversations where customer_id in (select id from customers where phone = any($1)))",
    "delete from chat_conversations where customer_id in (select id from customers where phone = any($1))",
  ]) {
    await db.query(sql, sql.includes("$1") ? [[phoneA, phoneB]] : []).catch(() => {});
  }
  if (savedLayouts) {
    await db.query("delete from site_layouts").catch(() => {});
    for (const row of savedLayouts) {
      await db
        .query(
          "insert into site_layouts(page, sections, updated_by, updated_at) values($1, $2, $3, $4)",
          [row.page, JSON.stringify(row.sections), row.updated_by, row.updated_at],
        )
        .catch((error) => console.log(`  (khôi phục bố cục: ${error.message})`));
    }
  }
  await cleanup(db, { phones: [phoneA, phoneB], adminIds });
  await db.end();
}
process.exit(t.summary());
