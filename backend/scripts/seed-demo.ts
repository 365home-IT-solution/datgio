/**
 * Nạp (hoặc xoá) dữ liệu MẪU để xem trước giao diện admin khi database còn trống: phòng, khung giờ và giá,
 * dịch vụ thêm, thành viên, khoảng 40 ngày đơn đặt phòng (có doanh thu, đơn hôm nay, đơn đã huỷ) và tin nhắn
 * chưa đọc. Dữ liệu có thể đoán được (cùng một lần chạy cho cùng kết quả) và đánh dấu để xoá sạch:
 *
 *   - đơn: mã `DEMO-…`;  phòng: slug `demo-…`;  dịch vụ: mô tả `seed:demo`;
 *   - thành viên: số điện thoại `09000000xx`;  khung giờ: loại `seed:demo`.
 *
 *   npm run seed:demo            # xoá dữ liệu mẫu cũ (nếu có) rồi nạp lại
 *   npm run seed:demo -- --reset # chỉ xoá dữ liệu mẫu
 *
 * Không đụng tới dữ liệu thật. Chỉ chạy trên database dev / staging.
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import pg from "pg";

try {
  process.loadEnvFile();
} catch {
  // Dùng biến môi trường sẵn có
}

const { values } = parseArgs({ options: { reset: { type: "boolean", default: false } } });

if (process.env.NODE_ENV === "production") {
  console.error("Từ chối chạy: đây là dữ liệu mẫu, không nạp vào production.");
  process.exit(1);
}

const DAY = 86_400_000;
const TZ = "Asia/Ho_Chi_Minh";
const vnDate = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);
const at = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);
/** Thứ trong tuần của một ngày YYYY-MM-DD (0 = Chủ nhật), tính theo lịch nên không phụ thuộc múi giờ máy */
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const isWeekend = (date: string) => [5, 6, 0].includes(weekdayOf(date));

/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống, cùng dữ liệu */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(365);
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ulid = () => Array.from({ length: 26 }, () => CROCKFORD[Math.floor(rand() * 32)]).join("");

const SLOTS: { start: string; end: string; label: string; price: number }[] = [
  { start: "10:30", end: "13:20", label: "10:30 - 13:20", price: 128_000 },
  { start: "13:50", end: "16:40", label: "13:50 - 16:40", price: 160_000 },
  { start: "17:10", end: "20:00", label: "17:10 - 20:00", price: 170_000 },
  { start: "20:30", end: "23:20", label: "20:30 - 23:20", price: 170_000 },
  { start: "23:50", end: "09:50", label: "23:50 - 9:50 (Qua đêm)", price: 230_000 },
];

const ROOMS = [
  { name: "Pixel", color: "#e9c46a", factor: 1 },
  { name: "Pinky", color: "#f4a6b7", factor: 1.1 },
  { name: "Crimson", color: "#c1495b", factor: 1.1 },
  { name: "Double Deluxe 304b", color: "#6a9fb5", factor: 1.4 },
];

const SERVICES = [
  { name: "Giặt ủi", price: 50_000, unit: "lượt" },
  { name: "Thuê xe máy", price: 120_000, unit: "ngày" },
  { name: "Ăn sáng", price: 40_000, unit: "suất" },
  { name: "Đưa đón sân bay", price: 200_000, unit: "chuyến" },
];

const GUESTS = [
  ["Nguyễn Minh Anh", "0900000001"],
  ["Trần Quốc Bảo", "0900000002"],
  ["Lê Thu Hà", "0900000003"],
  ["Phạm Gia Huy", "0900000004"],
  ["Võ Ngọc Lan", "0900000005"],
  ["Đặng Hoàng Nam", "0900000006"],
  ["Bùi Thanh Tâm", "0900000007"],
  ["Hoàng Tuấn Kiệt", "0900000008"],
] as const;

const WALK_IN = [
  "Đỗ Khánh Vy",
  "Mai Quốc Việt",
  "Ngô Bảo Châu",
  "Phan Thị Mai",
  "Lý Hoàng Long",
  "Huỳnh Gia Hân",
  "Dương Minh Khôi",
  "Trịnh Thu Trang",
];

const MESSAGES: [number, string, number, number][] = [
  [0, "Cho mình hỏi có thể nhận phòng sớm lúc 9h không ạ?", 4, 2],
  [2, "Mình đã chuyển khoản cọc, bạn kiểm tra giúp mình nhé.", 18, 1],
  [3, "Phòng có chỗ để nôi cho bé không? Cảm ơn shop.", 52, 2],
  [5, "Cho mình xin mã cổng, mình đến sớm hơn dự kiến.", 95, 1],
];

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = await pool.connect();

/** Xoá toàn bộ dữ liệu mẫu theo các dấu hiệu nhận biết (đơn trước, vì đơn tham chiếu phòng) */
async function reset() {
  await db.query("delete from orders where order_code like 'DEMO-%'");
  await db.query("delete from customers where phone like '09000000__'");
  await db.query("delete from additional_services where description = 'seed:demo'");
  await db.query("delete from rooms where slug like 'demo-%'");
  await db.query("delete from time_slots where type = 'seed:demo'");
}

try {
  await db.query("begin");
  await reset();
  if (values.reset) {
    await db.query("commit");
    console.log("Đã xoá dữ liệu mẫu.");
    db.release();
    await pool.end();
    process.exit(0);
  }

  const now = new Date();
  const branch = (
    await db.query<{ id: string }>(
      "select id from branches where deleted_at is null order by id limit 1",
    )
  ).rows[0];
  if (!branch)
    throw new Error("Chưa có chi nhánh nào: tạo một chi nhánh trước khi nạp dữ liệu mẫu.");
  const roomType = (await db.query<{ id: string }>("select id from room_types order by id limit 1"))
    .rows[0];

  /* ---- Phòng ---- */
  const rooms: { id: string; name: string; factor: number }[] = [];
  for (const [index, room] of ROOMS.entries()) {
    const id = ulid();
    await db.query(
      `insert into rooms (id, branch_id, room_type_id, name, slug, thumbnail_color, price, price_unit, sort_order, is_active, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, 'night', $8, true, $9, $9)`,
      [
        id,
        branch.id,
        roomType?.id ?? null,
        room.name,
        `demo-${index + 1}-${room.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        room.color,
        Math.round(230_000 * room.factor),
        index,
        now,
      ],
    );
    rooms.push({ id, name: room.name, factor: room.factor });
  }

  /* ---- Khung giờ và giá theo ngày (21 ngày trước tới 14 ngày sau) ---- */
  const slotIds: string[] = [];
  for (const slot of SLOTS) {
    const row = await db.query<{ id: string }>(
      `insert into time_slots (start_time, end_time, label, is_overnight, type, created_at, updated_at)
       values ($1, $2, $3, $4, 'seed:demo', $5, $5) returning id`,
      [slot.start, slot.end, slot.label, slot.end <= slot.start, now],
    );
    slotIds.push(row.rows[0].id);
  }
  for (const room of rooms) {
    for (let offset = -21; offset <= 14; offset++) {
      const date = vnDate(new Date(now.getTime() + offset * DAY));
      const weekend = isWeekend(date);
      for (const [i, slot] of SLOTS.entries()) {
        await db.query(
          `insert into room_time_slots (room_id, time_slot_id, date, price, checkin, checkout, status, is_overnight, created_at, updated_at)
           values ($1, $2, $3, $4, $5, $6, 'available', $7, $8, $8)`,
          [
            room.id,
            slotIds[i],
            date,
            Math.round((slot.price * room.factor * (weekend ? 1.2 : 1)) / 1000) * 1000,
            slot.start,
            slot.end,
            slot.end <= slot.start,
            now,
          ],
        );
      }
    }
  }

  /* ---- Dịch vụ thêm ---- */
  const services: { id: string; name: string; price: number }[] = [];
  for (const [index, service] of SERVICES.entries()) {
    const row = await db.query<{ id: string }>(
      `insert into additional_services (name, description, price, unit, is_active, sort_order, created_at, updated_at)
       values ($1, 'seed:demo', $2, $3, true, $4, $5, $5) returning id`,
      [service.name, service.price, service.unit, index, now],
    );
    await db.query(
      "insert into additional_service_branches (additional_service_id, branch_id) values ($1, $2)",
      [row.rows[0].id, branch.id],
    );
    services.push({ id: row.rows[0].id, name: service.name, price: service.price });
  }

  /* ---- Thành viên ---- */
  const members: { id: string; name: string; phone: string }[] = [];
  for (const [name, phone] of GUESTS) {
    const id = randomUUID();
    await db.query(
      "insert into customers (id, full_name, phone, status, created_at, updated_at) values ($1, $2, $3, 'active', $4, $4)",
      [id, name, phone, now],
    );
    members.push({ id, name, phone });
  }

  /* ---- Đơn đặt phòng: mỗi ô (phòng, ngày, khung giờ) có khoảng 35% khả năng đã có khách ---- */
  let sequence = 0;
  let orderCount = 0;
  for (const room of rooms) {
    for (let offset = -35; offset <= 10; offset++) {
      const date = vnDate(new Date(now.getTime() + offset * DAY));
      const weekend = isWeekend(date);
      for (const slot of SLOTS) {
        if (rand() > (weekend ? 0.5 : 0.3)) continue;
        const overnight = slot.end <= slot.start;
        const start = at(date, slot.start);
        const end = new Date(at(date, slot.end).getTime() + (overnight ? DAY : 0));
        const price = Math.round((slot.price * room.factor * (weekend ? 1.2 : 1)) / 1000) * 1000;

        const member = rand() < 0.45 ? pick(members) : null;
        const guestName = member?.name ?? pick(WALK_IN);
        const guestPhone = member?.phone ?? `09000100${String(Math.floor(rand() * 90) + 10)}`;
        const extra = rand() < 0.15 ? 50_000 : 0;
        const picked = rand() < 0.3 ? [pick(services)] : [];
        const servicesTotal = picked.reduce((sum, s) => sum + s.price, 0);
        const total = price + extra + servicesTotal;

        const cancelled = end < now ? rand() < 0.07 : rand() < 0.05;
        const finished = end < now;
        const running = start <= now && now < end;
        const stage = finished
          ? "checked_out"
          : running
            ? rand() < 0.5
              ? "staying"
              : "checked_in"
            : "pending";
        const payment = cancelled
          ? "cancelled_payment"
          : finished || running
            ? "paid"
            : pick(["paid", "paid", "deposit", "pending"] as const);
        const method = pick(["cash", "transfer"] as const);
        const created = new Date(start.getTime() - Math.floor(rand() * 3 * DAY) - 3_600_000);

        sequence += 1;
        const order = await db.query<{ id: string }>(
          `insert into orders (order_code, amount, surcharge, full_amount, buyer_name, buyer_phone, guest_count, customer_id, branch_id,
             status, order_status, checked_in_at, checked_out_at, cancelled_at, cancel_source, cancel_reason, created_at, updated_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17) returning id`,
          [
            `DEMO-${String(sequence).padStart(4, "0")}`,
            price,
            extra,
            total,
            guestName,
            guestPhone,
            1 + Math.floor(rand() * 3),
            member?.id ?? null,
            branch.id,
            payment,
            stage,
            stage === "pending"
              ? null
              : new Date(start.getTime() + Math.floor(rand() * 20) * 60_000),
            stage === "checked_out"
              ? new Date(end.getTime() - Math.floor(rand() * 15) * 60_000)
              : null,
            cancelled ? new Date(Math.min(now.getTime(), start.getTime() - 3_600_000)) : null,
            cancelled ? "admin" : null,
            cancelled ? "other" : null,
            created,
          ],
        );
        const orderId = order.rows[0].id;
        await db.query(
          `insert into order_items (order_id, room_id, name, price, quantity, checkin_date, checkout_date, is_overnight, created_at, updated_at)
           values ($1, $2, $3, $4, 1, $5, $6, $7, $8, $8)`,
          [orderId, room.id, room.name, price, start, end, overnight, created],
        );
        for (const service of picked) {
          await db.query(
            `insert into order_services (order_id, additional_service_id, service_name, price, quantity, subtotal, created_at, updated_at)
             values ($1, $2, $3, $4, 1, $4, $5, $5)`,
            [orderId, service.id, service.name, service.price, created],
          );
        }
        if (payment === "paid" || payment === "deposit") {
          await db.query(
            `insert into order_payments (order_id, kind, amount, method, status, paid_at, created_at, updated_at)
             values ($1, $2, $3, $4, 'paid', $5, $5, $5)`,
            [
              orderId,
              payment === "deposit" ? "deposit" : "full",
              total,
              method,
              new Date(created.getTime() + 60_000),
            ],
          );
        }
        orderCount += 1;
      }
    }
  }

  /* ---- Tin nhắn chưa đọc ---- */
  for (const [memberIndex, body, minutesAgo, unread] of MESSAGES) {
    const member = members[memberIndex];
    const sentAt = new Date(now.getTime() - minutesAgo * 60_000);
    const conversationId = ulid();
    await db.query(
      `insert into chat_conversations (id, customer_id, status, last_message_preview, last_message_at, admin_unread, created_at, updated_at)
       values ($1, $2, 'open', $3, $4, $5, $4, $4)`,
      [conversationId, member.id, body.slice(0, 200), sentAt, unread],
    );
    await db.query(
      `insert into chat_messages (id, conversation_id, sender_type, sender_id, body, created_at, updated_at)
       values ($1, $2, 'customer', $3, $4, $5, $5)`,
      [ulid(), conversationId, member.id, body, sentAt],
    );
  }

  await db.query("commit");
  console.log(
    `Đã nạp dữ liệu mẫu: ${rooms.length} phòng (có khung giờ và giá), ${services.length} dịch vụ, ${members.length} thành viên, ${orderCount} đơn đặt phòng, ${MESSAGES.length} cuộc tin nhắn chưa đọc.`,
  );
} catch (error) {
  await db.query("rollback");
  console.error("Không nạp được dữ liệu mẫu:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  db.release();
  await pool.end();
}
