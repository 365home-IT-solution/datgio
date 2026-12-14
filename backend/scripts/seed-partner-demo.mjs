/**
 * Dữ liệu mẫu cho khu đối tác và các mô-đun còn trống: gói dịch vụ, mã giảm giá, khuyến mãi, bảng giá, gói nhiều buổi,
 * kho (vật tư, phiếu nhập, xuất, kiểm kê), camera, vai trò và nhân viên của đối tác, huấn luyện viên, giải đấu, đánh giá.
 *
 * Chạy sau `npm run seed:sport-demo` (tạo 3 đối tác mẫu cùng sân và bảng giá). Cần backend đang chạy:
 *
 *   API_URL=http://127.0.0.1:4001 node scripts/seed-partner-demo.mjs
 *
 * - Làm qua API thật của backend (đúng luật nghiệp vụ, có nhật ký thao tác), tài khoản quản trị tạm được tạo rồi xoá.
 * - Chạy lại không tạo trùng: mỗi mục kiểm tra tên hoặc mã đã có chưa. Không sửa hay xoá dữ liệu có sẵn.
 * - Tài khoản chủ đối tác và nhân viên mẫu dùng mật khẩu `Datgio@2026` (chỉ dùng cho dữ liệu mẫu).
 */
import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { API, call, connectDb, createAdmin, vnDate } from "./e2e/lib.mjs";

const PASSWORD = "Datgio@2026";
const stamp = Date.now().toString(36);
const db = await connectDb();
const log = (ok, text) => console.log(`${ok ? "  +" : "  !"} ${text}`);
const items = (r) => (Array.isArray(r.json) ? r.json : (r.json?.items ?? []));
const day = (offset) => vnDate(offset);
const iso = (offset, hour = 0) => `${vnDate(offset)}T${String(hour).padStart(2, "0")}:00:00+07:00`;

const health = await call("GET", "/health").catch(() => null);
if (!health || health.status !== 200) {
  console.error(`Backend không phản hồi tại ${API}.`);
  process.exit(2);
}

const buyersOf = {
  "Pickleball Sài Gòn": [
    ["Nguyễn Hữu Phước", "0903412876"],
    ["Lâm Thị Bích Ngọc", "0938765210"],
  ],
  "Bóng đá Phương Nam": [["Hồ Quang Vinh", "0987123456"]],
  "Cầu lông Đồng Bằng": [["Đỗ Thị Mỹ Linh", "0912345098"]],
};
const adminIds = [];
async function main() {
  const admin = await createAdmin(db, stamp);
  adminIds.push(admin.id);
  if (!admin.token) throw new Error("Không đăng nhập được tài khoản quản trị tạm.");

  /* ---------- Gói dịch vụ ---------- */
  console.log("Gói dịch vụ đối tác");
  const existingPlans = items(await call("GET", "/admin/subscription-plans", admin.token));
  const planDefs = [
    {
      name: "Khởi đầu",
      description: "Dành cho chủ một sân nhỏ mới bắt đầu bán sân online.",
      priceVnd: 299_000,
      periodDiscounts: { 3: 5, 6: 10, 9: 12, 12: 15 },
      maxBranches: 1,
      features: ["courts", "bookings", "coupons", "promotions", "sepay_auto_confirm"],
      extraFeatures: ["Hỗ trợ qua Zalo trong giờ hành chính", "Trang đặt sân riêng trên datgio.vn"],
      isHighlighted: false,
      landingAddonPrice: 1_500_000,
      sortOrder: 1,
    },
    {
      name: "Chuyên nghiệp",
      description: "Đủ công cụ vận hành cụm sân: kho, camera, nhân viên và báo cáo.",
      priceVnd: 699_000,
      periodDiscounts: { 3: 5, 6: 10, 9: 14, 12: 20 },
      maxBranches: 3,
      features: [
        "courts",
        "bookings",
        "price_boards",
        "coupons",
        "promotions",
        "packages",
        "warehouse",
        "camera",
        "staff_accounts",
        "staff_permissions",
        "staff_roles",
        "audit_logs",
        "reports",
        "sepay_auto_confirm",
      ],
      extraFeatures: [
        "Hỗ trợ ưu tiên qua Zalo và điện thoại",
        "Hướng dẫn cài đặt ban đầu miễn phí",
        "Báo cáo doanh thu theo tháng",
      ],
      isHighlighted: true,
      landingAddonPrice: 1_000_000,
      sortOrder: 2,
    },
    {
      name: "Chuỗi sân",
      description:
        "Cho thương hiệu nhiều chi nhánh, cần phân quyền chi tiết và khách doanh nghiệp.",
      priceVnd: 1_499_000,
      periodDiscounts: { 3: 8, 6: 15, 9: 20, 12: 25 },
      maxBranches: null,
      features: [
        "courts",
        "bookings",
        "price_boards",
        "coupons",
        "promotions",
        "packages",
        "warehouse",
        "camera",
        "staff_accounts",
        "staff_permissions",
        "staff_roles",
        "audit_logs",
        "reports",
        "corporate",
        "sepay_auto_confirm",
      ],
      extraFeatures: [
        "Quản lý tài khoản riêng cho từng chi nhánh",
        "Kỹ thuật viên hỗ trợ tại chỗ khi triển khai camera",
      ],
      isHighlighted: false,
      landingAddonPrice: 0,
      sortOrder: 3,
    },
  ];
  if (existingPlans.length === 0) {
    for (const def of planDefs) {
      const res = await call("POST", "/admin/subscription-plans", admin.token, {
        trialMonths: 1,
        periodMonths: 1,
        isDefault: def.name === "Khởi đầu",
        isActive: true,
        ...def,
      });
      log(res.status === 201, `Gói ${def.name}${res.status === 201 ? "" : ` (${res.status})`}`);
    }
  } else {
    log(true, `Đã có ${existingPlans.length} gói, giữ nguyên`);
  }
  const plans = items(await call("GET", "/admin/subscription-plans", admin.token)).sort(
    (a, b) => a.priceVnd - b.priceVnd,
  );

  /* ---------- Đối tác mẫu: chủ tài khoản + gói đang dùng ---------- */
  console.log("Tài khoản chủ đối tác");
  const brands = [
    {
      partner: "Pickleball Sài Gòn",
      owner: ["Trần Quốc Bảo", "pickleball.saigon@example.com"],
      plan: plans[1] ?? plans[0],
      warehouse: true,
      cameras: ["Camera cổng vào", "Camera sân số 1 và 2"],
    },
    {
      partner: "Bóng đá Phương Nam",
      owner: ["Lê Thanh Phong", "bongda.phuongnam@example.com"],
      plan: plans[2] ?? plans[0],
      warehouse: true,
      cameras: ["Camera khán đài"],
    },
    {
      partner: "Cầu lông Đồng Bằng",
      owner: ["Nguyễn Thị Hồng Nhung", "caulong.dongbang@example.com"],
      plan: plans[0],
      warehouse: false,
      cameras: [],
    },
  ];
  const passwordHash = await hash(PASSWORD);
  for (const brand of brands) {
    const partner = (
      await db.query("select id from partners where name = $1 and deleted_at is null limit 1", [
        brand.partner,
      ])
    ).rows[0];
    if (!partner) {
      log(false, `Chưa có đối tác "${brand.partner}": chạy npm run seed:sport-demo trước`);
      continue;
    }
    brand.partnerId = partner.id;
    const owner = (await db.query("select id from users where email = $1", [brand.owner[1]]))
      .rows[0];
    if (!owner) {
      await db.query(
        "insert into users(id, full_name, email, password, partner_id, created_at, updated_at) values($1,$2,$3,$4,$5,now(),now())",
        [randomUUID(), brand.owner[0], brand.owner[1], passwordHash, partner.id],
      );
      log(true, `Chủ đối tác ${brand.owner[0]} (${brand.owner[1]})`);
    }
    const subscribed = (
      await db.query("select 1 from partner_subscriptions where partner_id = $1 limit 1", [
        partner.id,
      ])
    ).rowCount;
    if (!subscribed && brand.plan) {
      await db.query(
        `insert into partner_subscriptions(partner_id, plan_id, status, is_trial, started_at, expires_at, created_at, updated_at)
         values($1,$2,'active',false, now() - interval '20 days', now() + interval '345 days', now(), now())`,
        [partner.id, brand.plan.id],
      );
      log(true, `${brand.partner} đang dùng gói ${brand.plan.name}`);
    }
  }

  /* ---------- Dữ liệu từng đối tác (làm bằng tài khoản chủ đối tác) ---------- */
  const warehouseUnits = {};
  const wantUnits = ["cái", "quả", "chai", "chiếc", "hộp"];
  const unitList = items(await call("GET", "/admin/warehouse-units", admin.token));
  for (const name of wantUnits) {
    let unit = unitList.find((u) => u.name.toLowerCase() === name.toLowerCase());
    if (!unit) {
      const res = await call("POST", "/admin/warehouse-units", admin.token, { name });
      unit = res.json;
    }
    warehouseUnits[name] = unit?.id;
  }
  const categoryList = items(await call("GET", "/admin/warehouse-categories", admin.token));
  const categories = {};
  for (const name of ["Dụng cụ thi đấu", "Đồ uống", "Vệ sinh và bảo trì"]) {
    let category = categoryList.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (!category)
      category = (await call("POST", "/admin/warehouse-categories", admin.token, { name })).json;
    categories[name] = category?.id;
  }

  for (const brand of brands) {
    if (!brand.partnerId) continue;
    console.log(brand.partner);
    const login = await call("POST", "/auth/staff/login", null, {
      login: brand.owner[1],
      password: PASSWORD,
    });
    const token = login.json?.accessToken ?? login.json?.tokens?.accessToken;
    if (!token) {
      log(false, `Không đăng nhập được chủ đối tác (${login.status})`);
      continue;
    }
    const courts = items(await call("GET", "/admin/courts?limit=100", token));
    const court = courts[0];
    if (!court) {
      log(false, "Đối tác chưa có sân");
      continue;
    }
    const courtDetail = (await call("GET", `/admin/courts/${court.id}`, token)).json;
    const unitIds = (courtDetail?.units ?? []).map((u) => u.id);

    const known = async (path, key = "name") =>
      new Set(items(await call("GET", path, token)).map((row) => String(row[key]).toLowerCase()));

    /* Mã giảm giá */
    const coupons = await known("/admin/court-coupons", "code");
    const prefix = brand.partner
      .split(" ")
      .map((w) => w[0])
      .join("")
      .normalize("NFD")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase();
    for (const def of [
      {
        code: `${prefix}CHAOBAN`,
        name: "Chào bạn mới giảm 10%",
        type: "percentage",
        value: 10,
        maxDiscount: 40_000,
        usageLimit: 200,
        description: "Giảm 10% cho lần đặt sân đầu tiên, tối đa 40.000đ.",
      },
      {
        code: `${prefix}GIAM30K`,
        name: "Giảm 30.000đ đơn từ 300.000đ",
        type: "fixed",
        value: 30_000,
        minOrderValue: 300_000,
        usageLimit: 100,
        description: "Áp dụng cho đơn từ 300.000đ trở lên.",
      },
    ]) {
      if (coupons.has(def.code.toLowerCase())) continue;
      const res = await call("POST", "/admin/court-coupons", token, {
        applyType: "specific_court",
        courtId: court.id,
        startAt: iso(-7),
        endAt: iso(90, 23),
        isActive: true,
        ...def,
      });
      log(
        res.status === 201,
        `Mã ${def.code}${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
      );
    }

    /* Khuyến mãi */
    const promos = await known("/admin/court-promotions");
    for (const def of [
      {
        name: "Giờ vàng buổi trưa giảm 15%",
        labelClient: "-15%",
        type: "percentage",
        value: 15,
        days: [1, 2, 3, 4, 5],
        timeRanges: [{ start: "10:00", end: "15:00" }],
        description: "Sân trống buổi trưa các ngày trong tuần được giảm 15%.",
      },
      {
        name: "Chủ nhật vui vẻ giảm 20.000đ",
        labelClient: "-20K",
        type: "fixed",
        value: 20_000,
        days: [0],
        timeRanges: [],
        description: "Giảm 20.000đ mỗi giờ đặt vào Chủ nhật.",
      },
    ]) {
      if (promos.has(def.name.toLowerCase())) continue;
      const res = await call("POST", "/admin/court-promotions", token, {
        courtId: court.id,
        unitIds: [],
        timeSlotIds: [],
        excludedDates: [],
        startAt: iso(-3),
        endAt: iso(120, 23),
        isActive: true,
        ...def,
      });
      log(
        res.status === 201,
        `Khuyến mãi "${def.name}"${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
      );
    }

    /* Bảng giá nâng cao */
    const boards = await known("/admin/court-price-boards");
    for (const def of [
      {
        name: "Cuối tuần tăng 10%",
        note: "Thứ bảy và Chủ nhật nhu cầu cao.",
        weekdays: [6, 7],
        priority: 10,
        type: "percentage",
        value: 10,
      },
      {
        name: "Lễ 30/4 và 1/5 tăng 20%",
        note: "Dịp nghỉ lễ kéo dài.",
        startDate: "2027-04-29",
        endDate: "2027-05-03",
        priority: 30,
        type: "percentage",
        value: 20,
      },
    ]) {
      if (boards.has(def.name.toLowerCase())) continue;
      const res = await call("POST", "/admin/court-price-boards", token, {
        scope: "courts",
        courtIds: [court.id],
        unitIds: [],
        isActive: true,
        ...def,
      });
      log(
        res.status === 201,
        `Bảng giá "${def.name}"${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
      );
    }

    /* Camera */
    const cameras = await known("/admin/cameras");
    for (const [index, name] of brand.cameras.entries()) {
      if (cameras.has(name.toLowerCase())) continue;
      const res = await call("POST", "/admin/cameras", token, {
        courtId: court.id,
        name,
        streamKey: `${prefix.toLowerCase()}-cam-${index + 1}`,
        note: "Ghi hình liên tục, lưu 7 ngày",
        isActive: true,
        alertEnabled: index === 0,
        alertStart: index === 0 ? "22:30" : null,
        alertEnd: index === 0 ? "05:00" : null,
      });
      log(
        res.status === 201,
        `Camera "${name}"${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
      );
    }

    /* Kho */
    if (brand.warehouse) {
      const have = items(await call("GET", "/admin/warehouse-items", token));
      const skuOf = new Map(have.map((i) => [i.sku, i]));
      const drinks = [
        ["NUOC-SUOI-500", "Nước suối 500ml", "chai", "Đồ uống", 240, 0, 48, 5_000],
        ["NUOC-TANGLUC", "Nước tăng lực", "chai", "Đồ uống", 96, 0, 24, 12_000],
        ["KHAN-LAU", "Khăn lau sân", "cái", "Vệ sinh và bảo trì", 30, 0, 10, 15_000],
      ];
      const stock =
        {
          "Pickleball Sài Gòn": [
            ["VOT-PB-01", "Vợt pickleball cho thuê", "chiếc", "Dụng cụ thi đấu", 24, 6, 8, 180_000],
            ["BONG-PB-40", "Bóng pickleball thi đấu", "quả", "Dụng cụ thi đấu", 120, 0, 30, 25_000],
            ...drinks,
            ["BANG-DIEM", "Băng keo kẻ vạch sân", "cái", "Vệ sinh và bảo trì", 12, 0, 4, 65_000],
          ],
          "Bóng đá Phương Nam": [
            ["BONG-DA-5", "Bóng đá số 5 thi đấu", "quả", "Dụng cụ thi đấu", 18, 4, 6, 220_000],
            ["AO-BIB", "Áo bib phân đội", "cái", "Dụng cụ thi đấu", 40, 12, 10, 35_000],
            ["COC-TIEU", "Bộ cọc tiêu tập luyện", "hộp", "Dụng cụ thi đấu", 8, 0, 2, 90_000],
            ...drinks,
          ],
        }[brand.partner] ?? [];
      const ids = {};
      for (const [sku, name, unit, category, qty, inUse, min, price] of stock) {
        if (skuOf.has(sku)) {
          ids[sku] = skuOf.get(sku).id;
          continue;
        }
        const res = await call("POST", "/admin/warehouse-items", token, {
          sku,
          name,
          unitId: warehouseUnits[unit],
          categoryId: categories[category],
          quantity: qty,
          quantityInUse: inUse,
          minQuantity: min,
          unitPrice: price,
          isActive: true,
          description: "",
        });
        ids[sku] = res.json?.id;
        log(
          res.status === 201,
          `Vật tư ${name}${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
        );
      }
      const ins = items(await call("GET", "/admin/warehouse-stock-ins", token));
      if (ins.length === 0 && ids["NUOC-SUOI-500"]) {
        const a = await call("POST", "/admin/warehouse-stock-ins", token, {
          note: "Nhập lô nước đầu tuần từ đại lý",
          items: [
            { itemId: ids["NUOC-SUOI-500"], quantity: 96, unitPrice: 4_600 },
            { itemId: ids["NUOC-TANGLUC"], quantity: 48, unitPrice: 11_200 },
          ],
        });
        log(a.status === 201, "Phiếu nhập nước uống");
      }
      const outs = items(await call("GET", "/admin/warehouse-stock-outs", token));
      if (outs.length === 0 && ids["KHAN-LAU"]) {
        const b = await call("POST", "/admin/warehouse-stock-outs", token, {
          issuedTo: "Tổ vệ sinh sân",
          note: "Cấp khăn lau cho ca sáng",
          items: [{ itemId: ids["KHAN-LAU"], quantity: 6, reason: "housekeeping" }],
        });
        log(b.status === 201, "Phiếu xuất vật tư vệ sinh");
      }
      const checks = items(await call("GET", "/admin/warehouse-stock-checks", token));
      if (checks.length === 0 && (ids["BONG-PB-40"] || ids["BONG-DA-5"])) {
        const c = await call("POST", "/admin/warehouse-stock-checks", token, {
          note: "Kiểm kê cuối tháng",
          items: [
            {
              itemId: ids["BONG-PB-40"] ?? ids["BONG-DA-5"],
              actualQuantity: ids["BONG-PB-40"] ? 118 : 17,
              note: "Thiếu 1 đến 2 quả so với sổ",
            },
            {
              itemId: ids["VOT-PB-01"] ?? ids["AO-BIB"],
              actualQuantity: ids["VOT-PB-01"] ? 24 : 40,
            },
          ],
        });
        log(c.status === 201, "Phiếu kiểm kê cuối tháng");
      }
    }

    /* Vai trò và nhân viên của đối tác */
    const staffPlan = brand.plan?.features?.includes?.("staff_roles") ?? true;
    if (staffPlan && brand.partner === "Pickleball Sài Gòn") {
      const roles = items(await call("GET", "/admin/roles", token));
      const roleDefs = [
        {
          name: "le-tan",
          permissions: [
            "view_any_court_coupons",
            "view_court_coupons",
            "view_any_court_promotions",
            "view_court_promotions",
            "view_any_warehouse_items",
            "view_warehouse_items",
          ],
        },
        {
          name: "quan-ly-kho",
          permissions: [
            "view_any_warehouse_items",
            "view_warehouse_items",
            "create_warehouse_items",
            "update_warehouse_items",
            "view_any_warehouse_stock_ins",
            "view_warehouse_stock_ins",
            "create_warehouse_stock_ins",
            "view_any_warehouse_stock_outs",
            "view_warehouse_stock_outs",
            "create_warehouse_stock_outs",
            "view_any_warehouse_stock_checks",
            "view_warehouse_stock_checks",
            "create_warehouse_stock_checks",
          ],
        },
      ];
      for (const def of roleDefs) {
        if (roles.some((r) => r.name === def.name)) continue;
        const res = await call("POST", "/admin/roles", token, def);
        log(
          res.status === 201,
          `Vai trò ${def.name}${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
        );
      }
      const staff = items(await call("GET", "/admin/staff-users", token));
      for (const [fullName, email, role] of [
        ["Phạm Thu Hà", "ha.pham.pickleballsg@example.com", "le-tan"],
        ["Võ Minh Tuấn", "tuan.vo.pickleballsg@example.com", "quan-ly-kho"],
      ]) {
        if (staff.some((s) => s.email === email)) continue;
        const res = await call("POST", "/admin/staff-users", token, {
          fullName,
          email,
          password: PASSWORD,
          roles: [role],
        });
        log(
          res.status === 201,
          `Nhân viên ${fullName} (${role})${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
        );
        if (res.status === 201 && unitIds.length > 0) {
          await call("PUT", `/admin/staff-users/${res.json.id}/scope`, token, {
            courtIds: [court.id],
            onlyOwnBookings: false,
          });
        }
      }
    }

    /* Huấn luyện viên (admin tạo cho sân của đối tác) */
    const coachNames = new Set(
      items(await call("GET", `/admin/coaches?courtId=${court.id}`, admin.token)).map(
        (c) => c.name,
      ),
    );
    const coachDefs =
      {
        "Pickleball Sài Gòn": [
          [
            "Đặng Hoàng Long",
            "Pickleball cơ bản, kỹ thuật giao bóng",
            "Chứng chỉ HLV Pickleball cấp 1 (VPF)",
            4,
            250_000,
            "Từng thi đấu giải phong trào TP.HCM, dạy người mới bắt đầu và thiếu niên.",
          ],
          [
            "Mai Kim Ngân",
            "Chiến thuật đánh đôi",
            "Chứng chỉ HLV Pickleball cấp 2 (VPF)",
            6,
            300_000,
            "Chuyên huấn luyện đánh đôi nam nữ, có 6 năm kinh nghiệm.",
          ],
        ],
        "Bóng đá Phương Nam": [
          [
            "Trịnh Văn Khải",
            "Bóng đá sân 7, thủ môn",
            "Chứng chỉ HLV bóng đá cấp C (VFF)",
            8,
            350_000,
            "Cựu cầu thủ đội trẻ, dạy kỹ thuật cơ bản cho thiếu nhi.",
          ],
        ],
        "Cầu lông Đồng Bằng": [
          [
            "Ngô Thanh Sang",
            "Cầu lông đơn, di chuyển bước chân",
            "Trọng tài cầu lông cấp quốc gia",
            10,
            200_000,
            "Huấn luyện học viên mọi lứa tuổi, mạnh phần thể lực và bước chân.",
          ],
        ],
      }[brand.partner] ?? [];
    for (const [name, specialties, certifications, years, rate, bio] of coachDefs) {
      if (coachNames.has(name)) continue;
      const res = await call("POST", "/admin/coaches", admin.token, {
        courtId: court.id,
        name,
        specialties,
        certifications,
        yearsExperience: years,
        hourlyRate: rate,
        bio,
        isActive: true,
      });
      log(
        res.status === 201,
        `Huấn luyện viên ${name}${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
      );
    }

    /* Gói nhiều buổi + bán cho khách */
    if (brand.plan?.features?.includes?.("packages") ?? false) {
      const planList = items(
        await call("GET", `/admin/court-packages/plans?courtId=${court.id}`, admin.token),
      );
      const packageDefs = [
        ["Gói 10 buổi chơi linh hoạt", 10, 1_000_000, 180],
        ["Gói 20 buổi tiết kiệm", 20, 1_800_000, 365],
      ];
      for (const [name, sessionsCount, price, validityDays] of packageDefs) {
        if (planList.some((p) => p.name === name)) continue;
        const res = await call("POST", "/admin/court-packages/plans", admin.token, {
          courtId: court.id,
          name,
          sessionsCount,
          price,
          validityDays,
          isActive: true,
          unitIds: [],
        });
        log(
          res.status === 201,
          `Gói nhiều buổi "${name}"${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
        );
      }
      const sold = items(await call("GET", "/admin/court-packages/sold", admin.token));
      const plan10 = items(
        await call("GET", `/admin/court-packages/plans?courtId=${court.id}`, admin.token),
      ).find((p) => p.name === packageDefs[0][0]);
      if (plan10 && !sold.some((s) => s.courtId === court.id)) {
        for (const [buyerName, buyerPhone] of buyersOf[brand.partner] ?? []) {
          const res = await call("POST", "/admin/court-packages/sell", admin.token, {
            planId: plan10.id,
            buyerName,
            buyerPhone,
          });
          log(
            res.status === 201,
            `Bán gói cho ${buyerName}${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
          );
        }
      }
    }
  }

  /* ---------- Giải đấu ---------- */
  console.log("Giải đấu");
  const tournaments = items(await call("GET", "/admin/tournaments", admin.token)).map(
    (t) => t.title,
  );
  const first = brands.find((b) => b.partnerId);
  const tournamentDefs = [
    {
      title: "Giải Pickleball Mở rộng TP.HCM 2027",
      description:
        "Giải đôi nam nữ dành cho người chơi phong trào, thi đấu loại trực tiếp hai ngày cuối tuần.",
      location: "Pickleball Sài Gòn - Quận 7",
      start: 45,
      end: 46,
      deadline: 38,
      maxTeams: 32,
      entryFee: 300_000,
      prizeInfo: "Quán quân 5.000.000đ, á quân 3.000.000đ, hạng ba 1.500.000đ",
      status: "open",
    },
    {
      title: "Cup Bóng đá Phương Nam mùa xuân",
      description: "Giải bóng đá sân 7 dành cho các đội phong trào khu vực miền Nam.",
      location: "Bóng đá Phương Nam",
      start: 70,
      end: 78,
      deadline: 60,
      maxTeams: 16,
      entryFee: 2_000_000,
      prizeInfo: "Vô địch 20.000.000đ và cúp, á quân 8.000.000đ",
      status: "open",
    },
    {
      title: "Giải Cầu lông Đồng Bằng Tứ hùng",
      description: "Giải đơn nam nữ nhiều nhóm tuổi, thi đấu vòng tròn.",
      location: "Cầu lông Đồng Bằng",
      start: 20,
      end: 21,
      deadline: 14,
      maxTeams: 24,
      entryFee: 150_000,
      prizeInfo: "Huy chương và quà tài trợ cho top 4 mỗi nhóm tuổi",
      status: "draft",
    },
  ];
  for (const def of tournamentDefs) {
    if (tournaments.includes(def.title)) continue;
    const res = await call("POST", "/admin/tournaments", admin.token, {
      partnerId: first?.partnerId ?? null,
      title: def.title,
      description: def.description,
      location: def.location,
      startDate: day(def.start),
      endDate: day(def.end),
      registrationDeadline: day(def.deadline),
      maxTeams: def.maxTeams,
      entryFee: def.entryFee,
      prizeInfo: def.prizeInfo,
      status: def.status,
    });
    log(
      res.status === 201,
      `Giải "${def.title}"${res.status === 201 ? "" : ` (${res.status} ${res.json?.message ?? ""})`}`,
    );
  }

  /* ---------- Đánh giá của khách ---------- */
  console.log("Đánh giá sân");
  const comments = [
    [5, "Sân sạch, mặt sân êm, đèn sáng đều. Chủ sân nhiệt tình, sẽ quay lại thường xuyên."],
    [5, "Đặt sân qua app rất nhanh, đến nơi có người hướng dẫn nhận sân luôn. Rất hài lòng."],
    [4, "Sân đẹp, giờ cao điểm hơi đông nên phải chờ vài phút. Nước uống bán tại quầy giá hợp lý."],
    [4, "Chỗ để xe rộng, nhà vệ sinh sạch. Mong có thêm quạt ở khu nghỉ."],
    [5, "Cả nhóm chơi buổi tối rất vui, ánh sáng tốt không bị chói. Giá hợp lý so với khu vực."],
    [3, "Sân ổn nhưng hôm tôi đến mặt sân còn ướt do mưa, nhân viên lau khá lâu."],
    [4, "Thuê vợt tại sân tiện, vợt còn mới. Nhân viên thân thiện."],
    [5, "Tổ chức giải nội bộ công ty tại đây, được hỗ trợ rất tốt từ lúc đặt đến lúc thanh toán."],
  ];
  for (const brand of brands) {
    if (!brand.partnerId) continue;
    const court = (
      await db.query(
        "select id from courts where partner_id = $1 and deleted_at is null order by id limit 1",
        [brand.partnerId],
      )
    ).rows[0];
    if (!court) continue;
    const present = (
      await db.query("select count(*)::int c from court_ratings where court_id = $1", [court.id])
    ).rows[0].c;
    if (present >= 4) continue;
    const customers = (
      await db.query(
        `select c.id from customers c where c.deleted_at is null
           and not exists (select 1 from court_ratings r where r.customer_id = c.id and r.court_id = $1)
         order by c.created_at limit 5`,
        [court.id],
      )
    ).rows;
    for (const [index, customer] of customers.entries()) {
      const [star, comment] = comments[(index + brand.partner.length) % comments.length];
      await db.query(
        `insert into court_ratings(customer_id, court_id, star, comment, is_hidden, created_at, updated_at)
         values($1,$2,$3,$4,false, now() - ($5 || ' days')::interval, now() - ($5 || ' days')::interval)`,
        [customer.id, court.id, star, comment, String(index * 4 + 2)],
      );
    }
    log(customers.length > 0, `${brand.partner}: ${customers.length} đánh giá`);
  }
}

try {
  await main();
  console.log("Xong.");
} catch (error) {
  console.error(`LỖI: ${error.message}`);
  process.exitCode = 1;
} finally {
  for (const id of adminIds) {
    await db.query("delete from model_has_roles where model_id = $1", [id]).catch(() => {});
    await db.query("delete from audit_logs where user_id = $1", [id]).catch(() => {});
    await db.query("delete from users where id = $1", [id]).catch(() => {});
  }
  await db.end();
}
