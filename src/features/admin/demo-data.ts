import type { RangeSpec } from "@/features/admin/revenue-range";
import type { RevenueOverview, TodayOverview } from "@/types/admin";

/**
 * Dữ liệu mẫu để xem trước trang tổng quan khi chưa có đơn thật (mở `/admin/?demo=1`).
 * Chỉ dùng để trình bày giao diện, không ghi vào database và luôn có biểu ngữ báo đang xem dữ liệu mẫu.
 */

const DAY = 86_400_000;
const MIN = 60_000;
const vnDate = (d: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);

const pad = (n: number) => String(n).padStart(2, "0");

/** Các cột biểu đồ của kỳ (giờ / ngày / tháng) giống cách backend chia */
function demoBuckets(
  spec: RangeSpec,
  now: Date,
): { bucket: RevenueOverview["bucket"]; keys: string[] } {
  const today = vnDate(now);
  const dayKeys = (count: number, startOffset: number) =>
    Array.from({ length: count }, (_, i) =>
      vnDate(new Date(now.getTime() + (startOffset + i) * DAY)),
    );
  const [y, m] = today.split("-").map(Number);
  const monthDays = (year: number, month: number) => new Date(year, month, 0).getDate();
  const range = spec.key;
  switch (range) {
    case "today":
    case "yesterday": {
      const day = vnDate(new Date(now.getTime() - (range === "yesterday" ? DAY : 0)));
      return { bucket: "hour", keys: Array.from({ length: 24 }, (_, h) => `${day} ${pad(h)}`) };
    }
    case "7d":
      return { bucket: "day", keys: dayKeys(7, -6) };
    case "30d":
      return { bucket: "day", keys: dayKeys(30, -29) };
    case "90d":
      return { bucket: "day", keys: dayKeys(90, -89) };
    case "last_year":
      return {
        bucket: "month",
        keys: Array.from({ length: 12 }, (_, i) => `${y - 1}-${pad(i + 1)}`),
      };
    case "custom": {
      const start = Date.parse(`${spec.from ?? today}T00:00:00Z`);
      const end = Date.parse(`${spec.to ?? today}T00:00:00Z`);
      const count = Math.round((end - start) / DAY) + 1;
      if (count <= 1) {
        const day = spec.from ?? today;
        return { bucket: "hour", keys: Array.from({ length: 24 }, (_, h) => `${day} ${pad(h)}`) };
      }
      if (count > 92) {
        const keys: string[] = [];
        const first = new Date(start);
        for (let index = first.getUTCFullYear() * 12 + first.getUTCMonth(); ; index++) {
          const key = `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
          if (Date.parse(`${key}-01T00:00:00Z`) > end) break;
          keys.push(key);
        }
        return { bucket: "month", keys };
      }
      return {
        bucket: "day",
        keys: Array.from({ length: count }, (_, i) =>
          new Date(start + i * DAY).toISOString().slice(0, 10),
        ),
      };
    }
    case "this_month":
      return {
        bucket: "day",
        keys: Array.from({ length: monthDays(y, m) }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`),
      };
    case "last_month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return {
        bucket: "day",
        keys: Array.from({ length: monthDays(py, pm) }, (_, i) => `${py}-${pad(pm)}-${pad(i + 1)}`),
      };
    }
    case "year":
      return { bucket: "month", keys: Array.from({ length: 12 }, (_, i) => `${y}-${pad(i + 1)}`) };
  }
}

export function demoRevenue(spec: RangeSpec, now = new Date()): RevenueOverview {
  const range = spec.key;
  const { bucket, keys } = demoBuckets(spec, now);
  const today = vnDate(now);
  const nowHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      hour12: false,
    }).format(now),
  );
  const series = keys.map((date, i) => {
    // Cột ở tương lai chưa có doanh thu; ngày vắng khách xen kẽ để biểu đồ tự nhiên
    const future =
      bucket === "hour"
        ? range === "today" && i > nowHour
        : bucket === "day"
          ? date > today
          : date.slice(0, 7) > today.slice(0, 7);
    if (future) return { date, amount: 0 };
    const wave = 1 + Math.sin(i * 1.7) * 0.35;
    const base = bucket === "hour" ? 260_000 : bucket === "month" ? 62_000_000 : 2_300_000;
    const hourly = bucket === "hour" && (i < 7 || i > 22) ? 0 : 1;
    const gap = bucket === "day" && i % 11 === 4 ? 0 : 1;
    return { date, amount: Math.round((base * wave * hourly * gap) / 10_000) * 10_000 };
  });
  const revenue = series.reduce((sum, point) => sum + point.amount, 0);
  const orders = Math.max(1, Math.round(revenue / 520_000));
  return {
    range,
    from: keys[0].slice(0, 10),
    to: keys[keys.length - 1].slice(0, 10),
    bucket,
    revenue,
    prevRevenue: Math.round(revenue * 0.88),
    orders,
    prevOrders: Math.round(orders * 0.93),
    paid: Math.round(orders * 0.82),
    checkedIn: Math.round(orders * 0.7),
    staying: Math.round(orders * 0.08),
    checkedOut: Math.round(orders * 0.58),
    cancelled: Math.round(orders * 0.07),
    prevCancelled: Math.round(orders * 0.09),
    series,
    topCourts: [
      ["Pickleball Sài Gòn - Quận 7", 0.3],
      ["Cầu lông Đồng Bằng - Ninh Kiều", 0.22],
      ["Bóng đá Phương Nam - Bình Tân", 0.19],
      ["Tennis Thảo Điền - Thủ Đức", 0.15],
      ["Bóng bàn Hải Phòng - Lê Chân", 0.1],
    ].map(([name, share], i) => ({
      id: i + 1,
      name: String(name),
      revenue: Math.round((revenue * Number(share)) / 10_000) * 10_000,
      orders: Math.max(1, Math.round(orders * Number(share))),
    })),
    topCustomers: [
      ["Nguyễn Minh Anh", "0903 112 233", 0.08],
      ["Trần Quốc Bảo", "0912 445 566", 0.06],
      ["Lê Thị Hạnh", "0987 223 114", 0.05],
      ["Phạm Đức Thịnh", "0938 667 889", 0.04],
      ["Võ Ngọc Lan", "0976 554 321", 0.035],
    ].map(([name, phone, share]) => ({
      name: String(name),
      phone: String(phone),
      revenue: Math.round((revenue * Number(share)) / 10_000) * 10_000,
      orders: Math.max(1, Math.round(orders * Number(share) * 0.9)),
    })),
  };
}

export function demoToday(now = new Date()): TodayOverview {
  const day = vnDate(now);
  const at = (time: string) => new Date(`${day}T${time}:00+07:00`).toISOString();
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MIN).toISOString();
  const booking = (
    id: string,
    guest: string,
    room: string,
    branch: string,
    checkin: string,
    checkout: string,
    stage: string,
    payment: string,
    cancelled = false,
  ) => ({
    id,
    orderCode: `DEMO-${id}`,
    guest,
    room,
    branch,
    checkinAt: at(checkin),
    checkoutAt: at(checkout),
    stage,
    cancelled,
    payment,
  });

  return {
    bookingTotal: 7,
    bookings: [
      booking(
        "1",
        "Nguyễn Minh Anh",
        "Phòng 301 · Studio ban công",
        "datgio.vn Quận 1",
        "09:30",
        "11:30",
        "checked_in",
        "paid",
      ),
      booking(
        "2",
        "Trần Quốc Bảo",
        "Phòng 205 · Deluxe giường đôi",
        "datgio.vn Quận 3",
        "12:00",
        "14:00",
        "pending",
        "paid",
      ),
      booking(
        "3",
        "Lê Thu Hà",
        "Phòng 118 · Standard",
        "datgio.vn Quận 1",
        "14:30",
        "22:00",
        "pending",
        "deposit",
      ),
      booking(
        "4",
        "Phạm Gia Huy",
        "Phòng 402 · Family",
        "datgio.vn Bình Thạnh",
        "16:00",
        "10:00",
        "pending",
        "pending",
      ),
      booking(
        "5",
        "Võ Ngọc Lan",
        "Phòng 210 · Studio",
        "datgio.vn Quận 3",
        "18:30",
        "08:00",
        "pending",
        "paid",
        true,
      ),
      booking(
        "6",
        "Đặng Hoàng Nam",
        "Phòng 501 · Penthouse",
        "datgio.vn Bình Thạnh",
        "20:00",
        "12:00",
        "pending",
        "paid",
      ),
    ],
    unreadTotal: 5,
    messages: [
      {
        id: "m1",
        customer: "Nguyễn Minh Anh",
        preview: "Cho mình hỏi có thể đổi sang khung giờ muộn hơn không ạ?",
        at: ago(4),
        unread: 2,
      },
      {
        id: "m2",
        customer: "Lê Thu Hà",
        preview: "Mình đã chuyển khoản cọc, bạn kiểm tra giúp mình nhé.",
        at: ago(18),
        unread: 1,
      },
      {
        id: "m3",
        customer: "Phạm Gia Huy",
        preview: "Phòng có chỗ để nôi cho bé không? Cảm ơn shop.",
        at: ago(52),
        unread: 2,
      },
    ],
    log: [
      {
        id: "l1",
        kind: "checkin",
        at: ago(35),
        guest: "Nguyễn Minh Anh",
        room: "Phòng 301 · Studio ban công",
      },
      {
        id: "l2",
        kind: "checkout",
        at: ago(95),
        guest: "Hoàng Tuấn Kiệt",
        room: "Phòng 112 · Standard",
      },
      {
        id: "l3",
        kind: "checkin",
        at: ago(160),
        guest: "Bùi Thanh Tâm",
        room: "Phòng 207 · Deluxe",
      },
      {
        id: "l4",
        kind: "checkout",
        at: ago(300),
        guest: "Đỗ Khánh Vy",
        room: "Phòng 505 · Family",
      },
      {
        id: "l5",
        kind: "checkin",
        at: ago(1_500),
        guest: "Mai Quốc Việt",
        room: "Phòng 303 · Studio",
      },
      {
        id: "l6",
        kind: "checkout",
        at: ago(1_620),
        guest: "Ngô Bảo Châu",
        room: "Phòng 118 · Standard",
      },
    ],
  };
}
