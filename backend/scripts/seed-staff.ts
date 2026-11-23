/**
 * Tạo (hoặc đặt lại mật khẩu) một tài khoản trong bảng `users` và gán role, để thử đăng nhập admin /
 * đối tác khi database chưa có dữ liệu.
 *
 *   npm run seed:staff -- --email admin@365home.vn --password "mat-khau-dai" --role super-admin
 *   npm run seed:staff -- --email doitac@example.com --password "..." --partner <partner-uuid>
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { hash } from "@node-rs/argon2";
import pg from "pg";

try {
  process.loadEnvFile();
} catch {
  // Dùng biến môi trường sẵn có
}

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    password: { type: "string" },
    name: { type: "string", default: "Quản trị 365home" },
    role: { type: "string" },
    partner: { type: "string" },
  },
});

if (!values.email || !values.password || values.password.length < 8) {
  console.error("Cần --email và --password (ít nhất 8 ký tự).");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("begin");
  const now = new Date();
  const passwordHash = await hash(values.password);
  const email = values.email.trim().toLowerCase();
  const existing = await client.query<{ id: string }>("select id from users where email = $1", [
    email,
  ]);
  const id = existing.rows[0]?.id ?? randomUUID();
  if (existing.rows[0]) {
    await client.query("update users set password = $2, updated_at = $3 where id = $1", [
      id,
      passwordHash,
      now,
    ]);
  } else {
    await client.query(
      `insert into users (id, full_name, email, partner_id, password, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $6)`,
      [id, values.name, email, values.partner ?? null, passwordHash, now],
    );
  }
  if (values.role) {
    const role = await client.query<{ id: string }>(
      `insert into roles (name, guard_name, created_at, updated_at) values ($1, 'web', $2, $2)
       on conflict (name, guard_name) do update set updated_at = excluded.updated_at
       returning id`,
      [values.role, now],
    );
    await client.query(
      `insert into model_has_roles (role_id, model_type, model_id) values ($1, 'App\\Models\\User', $2)
       on conflict do nothing`,
      [role.rows[0].id, id],
    );
  }
  await client.query("commit");
  console.log(
    `Đã ${existing.rows[0] ? "cập nhật" : "tạo"} tài khoản ${email} (${id})${values.role ? `, role ${values.role}` : ""}.`,
  );
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  client.release();
  await pool.end();
}
