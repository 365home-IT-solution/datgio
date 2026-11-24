// Kiểm tra database rồi chạy migration khi triển khai (deploy-bundle.sh gọi script này, chạy trong thư mục backend).
//
// - Schema lấy từ DATABASE_SCHEMA (mặc định public), giống ứng dụng; không phụ thuộc `?schema=` trong DATABASE_URL.
// - Schema chưa có thì tạo. Schema trống hoặc đã có lịch sử migration: chạy `prisma migrate deploy`.
// - Schema đã có đủ bảng của 0_init nhưng chưa có lịch sử (vd nhập từ bản dump v3): đánh dấu 0_init đã chạy
//   (baseline) rồi chạy `migrate deploy`.
// - Schema có bảng nhưng thiếu bảng của 0_init: dừng và báo rõ, không sửa gì.
// Script không xoá hay di chuyển dữ liệu.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

const INIT_MIGRATION = "0_init";
const HISTORY_TABLE = "_prisma_migrations";
// Chữ, số, gạch dưới (cho phép bắt đầu bằng số như `365home`); tên luôn được đặt trong dấu nháy kép khi dùng
const SCHEMA_NAME = /^[A-Za-z0-9_]+$/;

/** Tên các bảng do migration 0_init tạo. */
export function parseExpectedTables(sql) {
  return [...sql.matchAll(/^CREATE TABLE "([^"]+)"/gm)].map((match) => match[1]);
}

/** DATABASE_URL kèm `?schema=<schema>` cho Prisma CLI. */
export function withSchema(databaseUrl, schema) {
  const url = new URL(databaseUrl);
  url.searchParams.set("schema", schema);
  return url.toString();
}

/** DATABASE_URL không có `?schema=` cho client pg (pg không dùng tham số này). */
export function withoutSchema(databaseUrl) {
  const url = new URL(databaseUrl);
  url.searchParams.delete("schema");
  return url.toString();
}

/** Danh sách bảng của schema và đã có lịch sử migration hay chưa. */
export async function inspectSchema(client, schema) {
  const exists = await client.query(
    "select 1 from information_schema.schemata where schema_name = $1",
    [schema],
  );
  const { rows } = await client.query(
    "select table_name from information_schema.tables where table_schema = $1 and table_type = 'BASE TABLE'",
    [schema],
  );
  const names = rows.map((row) => row.table_name);
  return {
    exists: exists.rows.length > 0,
    hasHistory: names.includes(HISTORY_TABLE),
    tables: names.filter((name) => name !== HISTORY_TABLE),
  };
}

/** Quyết định việc cần làm với schema đích. */
export function decide({ hasHistory, tables }, expected) {
  if (hasHistory || tables.length === 0) return { action: "deploy" };
  const have = new Set(tables);
  const missing = expected.filter((table) => !have.has(table));
  if (missing.length === 0) return { action: "baseline" };
  return { action: "abort", missing };
}

function runPrisma(args, env) {
  const bin = path.join(process.cwd(), "node_modules", "prisma", "build", "index.js");
  const result = spawnSync(process.execPath, [bin, ...args], { stdio: "inherit", env });
  if (result.status !== 0) {
    console.error(`prisma ${args.join(" ")} lỗi (mã ${result.status}).`);
    process.exit(result.status ?? 1);
  }
}

async function main() {
  try {
    process.loadEnvFile();
  } catch {
    // Không có file .env: dùng biến môi trường sẵn có
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("Thiếu DATABASE_URL.");
  const schema = process.env.DATABASE_SCHEMA || "public";
  if (!SCHEMA_NAME.test(schema)) throw new Error(`DATABASE_SCHEMA không hợp lệ: ${schema}`);

  const expected = parseExpectedTables(
    readFileSync(path.join("prisma", "migrations", INIT_MIGRATION, "migration.sql"), "utf8"),
  );
  if (expected.length === 0)
    throw new Error(`Không đọc được danh sách bảng của ${INIT_MIGRATION}.`);

  const client = new pg.Client({ connectionString: withoutSchema(databaseUrl) });
  await client.connect();
  let state;
  let strayInPublic = false;
  try {
    state = await inspectSchema(client, schema);
    if (!state.exists) {
      console.log(`→ Tạo schema "${schema}"`);
      await client.query(`create schema "${schema}"`);
    }
    if (schema !== "public") {
      const pub = await inspectSchema(client, "public");
      const have = new Set(pub.tables);
      strayInPublic = pub.hasHistory || expected.every((table) => have.has(table));
    }
  } finally {
    await client.end();
  }

  const plan = decide(state, expected);
  console.log(
    `→ Schema "${schema}": ${state.tables.length} bảng, ${state.hasHistory ? "đã có" : "chưa có"} lịch sử migration`,
  );
  if (plan.action === "abort") {
    console.error(
      `Schema "${schema}" đã có bảng nhưng thiếu ${plan.missing.length}/${expected.length} bảng của ${INIT_MIGRATION} ` +
        `(vd ${plan.missing.slice(0, 5).join(", ")}). Không tự sửa: kiểm tra DATABASE_SCHEMA hoặc dữ liệu đã nhập.`,
    );
    process.exit(1);
  }

  const env = { ...process.env, DATABASE_URL: withSchema(databaseUrl, schema) };
  if (plan.action === "baseline") {
    console.log(
      `→ Đủ bảng của ${INIT_MIGRATION} nhưng chưa có lịch sử: đánh dấu ${INIT_MIGRATION} đã chạy (baseline)`,
    );
    runPrisma(["migrate", "resolve", "--applied", INIT_MIGRATION], env);
  }
  runPrisma(["migrate", "deploy"], env);

  if (strayInPublic) {
    console.warn(
      `Cảnh báo: schema "public" còn bảng của migration cũ (tạo trước khi đặt DATABASE_SCHEMA). ` +
        `Không tự xoá; nếu không cần: DROP SCHEMA public CASCADE; CREATE SCHEMA public;`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
