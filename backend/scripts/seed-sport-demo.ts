/**
 * Tạo dữ liệu mẫu cho luồng đặt sân: Đối tác → Chi nhánh (sân thể thao) → Sân (sân chơi) → bảng giá, theo bộ mẫu của
 * 365sport (Pickleball Sài Gòn, Bóng đá Phương Nam, Cầu lông Đồng Bằng), kèm dịch vụ đi kèm.
 *
 *   npm run seed:sport-demo
 *
 * - Chạy lại không tạo trùng: đối tác khớp theo tên, sân theo slug, sân chơi theo tên, dịch vụ theo tên.
 * - Chỉ thêm, không sửa hay xoá dữ liệu có sẵn.
 * - Từ chối chạy vào database server (cấu hình `.env.server-db`) nếu không có `--allow-server`.
 */
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import pg from "pg";

try {
  process.loadEnvFile();
} catch {
  // Dùng biến môi trường sẵn có
}

const { values } = parseArgs({ options: { "allow-server": { type: "boolean", default: false } } });

type Branch = {
  name: string;
  slug: string;
  address: string;
  province: [code: number, name: string];
  lat: number;
  lng: number;
};

type Brand = {
  partner: string;
  /** slug của `sport_categories` */
  sport: string;
  /** Giá một giờ: thường (05:00 đến 17:00) và giờ cao điểm (17:00 đến 22:00) */
  base: number;
  peak: number;
  services: [name: string, price: number][];
  branches: Branch[];
};

const BRANDS: Brand[] = [
  {
    partner: "Pickleball Sài Gòn",
    sport: "pickeball",
    base: 120_000,
    peak: 170_000,
    services: [
      ["Thuê vợt pickleball", 30_000],
      ["Bóng pickleball", 20_000],
      ["Nước suối", 10_000],
      ["Nước tăng lực", 20_000],
    ],
    branches: [
      {
        name: "Pickleball Sài Gòn - Quận 7",
        slug: "pickleball-sai-gon-cs1",
        address: "Quận 7, TP. Hồ Chí Minh",
        province: [79, "Hồ Chí Minh"],
        lat: 10.734,
        lng: 106.722,
      },
      {
        name: "Pickleball Sài Gòn - Thủ Đức",
        slug: "pickleball-sai-gon-cs2",
        address: "TP. Thủ Đức, TP. Hồ Chí Minh",
        province: [79, "Hồ Chí Minh"],
        lat: 10.85,
        lng: 106.771,
      },
    ],
  },
  {
    partner: "Bóng đá Phương Nam",
    sport: "bong-da",
    base: 350_000,
    peak: 490_000,
    services: [
      ["Thuê áo bib (bộ 10 áo)", 50_000],
      ["Thuê bóng", 30_000],
      ["Nước suối", 10_000],
      ["Trọng tài", 150_000],
    ],
    branches: [
      {
        name: "Bóng đá Phương Nam - Bình Tân",
        slug: "bong-da-phuong-nam-cs1",
        address: "Quận Bình Tân, TP. Hồ Chí Minh",
        province: [79, "Hồ Chí Minh"],
        lat: 10.765,
        lng: 106.603,
      },
      {
        name: "Bóng đá Phương Nam - Biên Hòa",
        slug: "bong-da-phuong-nam-cs2",
        address: "TP. Biên Hòa, Đồng Nai",
        province: [75, "Đồng Nai"],
        lat: 10.95,
        lng: 106.824,
      },
    ],
  },
  {
    partner: "Cầu lông Đồng Bằng",
    sport: "cau-long",
    base: 90_000,
    peak: 130_000,
    services: [
      ["Thuê vợt cầu lông", 20_000],
      ["Cầu lông (1 quả)", 25_000],
      ["Nước suối", 10_000],
      ["Khăn lạnh", 5_000],
    ],
    branches: [
      {
        name: "Cầu lông Đồng Bằng - Ninh Kiều",
        slug: "cau-long-dong-bang-cs1",
        address: "Quận Ninh Kiều, TP. Cần Thơ",
        province: [92, "Cần Thơ"],
        lat: 10.034,
        lng: 105.788,
      },
      {
        name: "Cầu lông Đồng Bằng - Long Xuyên",
        slug: "cau-long-dong-bang-cs2",
        address: "TP. Long Xuyên, An Giang",
        province: [91, "An Giang"],
        lat: 10.376,
        lng: 105.435,
      },
    ],
  },
];

const UNITS = ["Sân 1", "Sân 2"];
/** Giờ mở cửa và mốc giờ cao điểm, tính bằng phút từ 0 giờ */
const OPEN = 5 * 60;
const PEAK_FROM = 17 * 60;
const CLOSE = 22 * 60;
const ALL_WEEK = 127;

/** Host, cổng và tên database của một chuỗi kết nối (để so sánh, không in mật khẩu) */
function target(url: string): string {
  const parsed = new URL(url);
  return `${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Thiếu DATABASE_URL trong backend/.env");
  process.exit(1);
}
if (!values["allow-server"] && existsSync(".env.server-db")) {
  const line = readFileSync(".env.server-db", "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith("DATABASE_URL="));
  if (line && target(line.slice("DATABASE_URL=".length)) === target(url)) {
    console.error(
      "Đang trỏ database SERVER. Dữ liệu mẫu sẽ hiện trên website thật.\n" +
        "Chuyển sang local: npm run db:use -- local (hoặc thêm --allow-server nếu thật sự muốn).",
    );
    process.exit(1);
  }
}

const schema = process.env.DATABASE_SCHEMA || "public";
const pool = new pg.Pool({ connectionString: url, options: `-c search_path="${schema}"` });
const client = await pool.connect();
const created = { partners: 0, courts: 0, units: 0, priceTables: 0, services: 0, assigns: 0 };

try {
  await client.query("begin");
  const now = new Date();

  for (const brand of BRANDS) {
    const category = await client.query<{ id: string }>(
      "select id from sport_categories where slug = $1",
      [brand.sport],
    );
    if (!category.rows[0]) throw new Error(`Chưa có danh mục môn "${brand.sport}".`);

    // Đối tác (đã xác nhận để hiện trong ô "Đối tác")
    let partnerId = (
      await client.query<{ id: string }>(
        "select id from partners where name = $1 and deleted_at is null",
        [brand.partner],
      )
    ).rows[0]?.id;
    if (!partnerId) {
      partnerId = randomUUID();
      await client.query(
        `insert into partners (id, name, partner_type, verification_status, verified_at, is_active, created_at, updated_at)
         values ($1, $2, 'sport', 'approved', $3, true, $3, $3)`,
        [partnerId, brand.partner, now],
      );
      created.partners += 1;
    }

    // Dịch vụ đi kèm (tên duy nhất toàn hệ thống: dùng lại nếu đã có)
    const serviceIds: string[] = [];
    for (const [name, price] of brand.services) {
      let id = (
        await client.query<{ id: string }>("select id from court_services where name = $1", [name])
      ).rows[0]?.id;
      if (!id) {
        id = (
          await client.query<{ id: string }>(
            `insert into court_services (name, price, is_active, sort_order, created_at, updated_at)
             values ($1, $2, true, 0, $3, $3) returning id`,
            [name, price, now],
          )
        ).rows[0].id;
        created.services += 1;
      }
      serviceIds.push(id);
    }

    for (const [index, branch] of brand.branches.entries()) {
      // Chi nhánh = sân thể thao
      let courtId = (
        await client.query<{ id: string }>(
          "select id from courts where slug = $1 and deleted_at is null",
          [branch.slug],
        )
      ).rows[0]?.id;
      if (!courtId) {
        courtId = (
          await client.query<{ id: string }>(
            `insert into courts (sport_category_id, partner_id, name, slug, short_description, address,
               province_code, province_name, latitude, longitude, is_active, is_featured, sort_order, created_at, updated_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, false, $11, $12, $12) returning id`,
            [
              category.rows[0].id,
              partnerId,
              branch.name,
              branch.slug,
              `${brand.partner}, ${branch.address}`,
              branch.address,
              branch.province[0],
              branch.province[1],
              branch.lat,
              branch.lng,
              index,
              now,
            ],
          )
        ).rows[0].id;
        created.courts += 1;
      }

      // Sân chơi (Sân 1, Sân 2) dùng bảng giá chung
      for (const [order, unitName] of UNITS.entries()) {
        const exists = await client.query(
          "select 1 from court_units where court_id = $1 and name = $2",
          [courtId, unitName],
        );
        if (exists.rowCount === 0) {
          await client.query(
            `insert into court_units (court_id, name, price_mode, is_active, sort_order, created_at, updated_at)
             values ($1, $2, 'shared', true, $3, $4, $4)`,
            [courtId, unitName, order, now],
          );
          created.units += 1;
        }
      }

      // Bảng giá chung: giá thường 05:00 đến 17:00, giờ cao điểm 17:00 đến 22:00, mọi ngày trong tuần
      const hasTable = await client.query(
        "select 1 from court_price_tables where court_id = $1 and unit_id is null",
        [courtId],
      );
      if (hasTable.rowCount === 0) {
        const table = (
          await client.query<{ id: string }>(
            `insert into court_price_tables (court_id, unit_id, created_at, updated_at)
             values ($1, null, $2, $2) returning id`,
            [courtId, now],
          )
        ).rows[0].id;
        const column = (
          await client.query<{ id: string }>(
            `insert into court_price_columns (table_id, name, is_base, sort_order)
             values ($1, 'Cố định', true, 0) returning id`,
            [table],
          )
        ).rows[0].id;
        const rows: [number, number, number][] = [
          [OPEN, PEAK_FROM, brand.base],
          [PEAK_FROM, CLOSE, brand.peak],
        ];
        for (const [order, [from, to, price]] of rows.entries()) {
          const row = (
            await client.query<{ id: string }>(
              `insert into court_price_rows (table_id, weekdays, start_minute, end_minute, sort_order)
               values ($1, $2, $3, $4, $5) returning id`,
              [table, ALL_WEEK, from, to, order],
            )
          ).rows[0].id;
          await client.query(
            "insert into court_price_cells (row_id, column_id, price) values ($1, $2, $3)",
            [row, column, price],
          );
        }
        created.priceTables += 1;
      }

      for (const serviceId of serviceIds) {
        const result = await client.query(
          `insert into court_service_assigns (court_id, service_id) values ($1, $2)
           on conflict do nothing`,
          [courtId, serviceId],
        );
        created.assigns += result.rowCount ?? 0;
      }
    }
  }

  await client.query("commit");
  console.log(`Database: ${target(url)} (schema ${schema})`);
  console.log(
    `Đã tạo: ${created.partners} đối tác, ${created.courts} chi nhánh, ${created.units} sân chơi, ` +
      `${created.priceTables} bảng giá, ${created.services} dịch vụ, ${created.assigns} gán dịch vụ.`,
  );
  if (Object.values(created).every((count) => count === 0)) {
    console.log("Dữ liệu mẫu đã có sẵn, không thay đổi gì.");
  }
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  client.release();
  await pool.end();
}
