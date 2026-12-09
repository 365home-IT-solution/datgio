import { bookingScope, courtScope } from "../access/court-scope.js";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export type TodayBooking = {
  id: string;
  orderCode: string | null;
  guest: string;
  room: string;
  branch: string | null;
  /** Giờ nhận phòng dự kiến (ISO) */
  checkinAt: string | null;
  checkoutAt: string | null;
  /** pending | checked_in | staying | checked_out */
  stage: string;
  cancelled: boolean;
  /** pending | deposit | paid | failed | cancelled_payment | refunded */
  payment: string | null;
};

export type TodayMessage = {
  id: string;
  customer: string;
  preview: string;
  at: string | null;
  unread: number;
};

export type TodayLogEntry = {
  id: string;
  kind: "checkin" | "checkout";
  at: string;
  guest: string;
  room: string;
};

export type TodayOverview = {
  bookings: TodayBooking[];
  bookingTotal: number;
  messages: TodayMessage[];
  unreadTotal: number;
  log: TodayLogEntry[];
};

const TZ = "Asia/Ho_Chi_Minh";
const DAY = 86_400_000;

/** 00:00 hôm nay theo giờ Việt Nam (UTC+7, không có giờ mùa hè) */
function startOfVnDay(now: Date): Date {
  const ymd = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(now);
  return new Date(`${ymd}T00:00:00+07:00`);
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** Dữ liệu vận hành trong ngày cho trang Tổng quan: đặt sân hôm nay, tin nhắn chưa đọc, nhật ký nhận / trả sân */
@Injectable()
export class TodayService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<TodayOverview> {
    const now = new Date();
    const start = startOfVnDay(now);
    const end = new Date(start.getTime() + DAY);
    const dayText = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(now);
    const day = new Date(`${dayText}T00:00:00Z`);

    // Đơn có khung giờ hôm nay (như danh sách đơn nhận sân trong ngày), bỏ đơn chờ thanh toán đã hết hạn
    const todayWhere = {
      slot_date: day,
      status: "active",
      court_bookings: { status: { in: ["pending", "confirmed", "completed"] }, ...bookingScope() },
    };

    const [slots, conversations, unread, logRows] = await Promise.all([
      this.prisma.court_booking_slots.findMany({
        where: todayWhere,
        orderBy: [{ start_minute: "asc" }, { id: "asc" }],
        include: {
          court_units: { select: { name: true, courts: { select: { name: true } } } },
          court_bookings: {
            select: {
              id: true,
              code: true,
              buyer_name: true,
              status: true,
              checked_in_at: true,
              checked_out_at: true,
              customers: { select: { full_name: true } },
            },
          },
        },
      }),
      this.prisma.chat_conversations.findMany({
        where: { admin_unread: { gt: 0 } },
        orderBy: { last_message_at: "desc" },
        take: 4,
        include: { customers: { select: { full_name: true, phone: true } } },
      }),
      this.prisma.chat_conversations.aggregate({ _sum: { admin_unread: true } }),
      this.prisma.court_bookings.findMany({
        where: {
          AND: [bookingScope()],
          OR: [
            { checked_in_at: { gte: new Date(now.getTime() - 2 * DAY) } },
            { checked_out_at: { gte: new Date(now.getTime() - 2 * DAY) } },
          ],
        },
        take: 30,
        include: {
          courts: { select: { name: true } },
          customers: { select: { full_name: true } },
        },
      }),
    ]);
    void end;

    const guestOf = (o: { buyer_name: string; customers: { full_name: string | null } | null }) =>
      o.buyer_name.trim() || o.customers?.full_name?.trim() || "Khách";

    // Mỗi đơn một dòng, theo khung giờ sớm nhất trong ngày
    const byBooking = new Map<string, (typeof slots)[number][]>();
    for (const slot of slots) {
      const key = String(slot.booking_id);
      byBooking.set(key, [...(byBooking.get(key) ?? []), slot]);
    }
    const bookings: TodayBooking[] = [...byBooking.values()].map((rows) => {
      const first = rows[0];
      const last = rows[rows.length - 1];
      const booking = first.court_bookings;
      const at = (minute: number) => new Date(start.getTime() + minute * 60_000);
      return {
        id: String(booking.id),
        orderCode: booking.code,
        guest: guestOf(booking),
        room: first.court_units.name,
        branch: first.court_units.courts.name,
        checkinAt: at(first.start_minute).toISOString(),
        checkoutAt: at(last.end_minute).toISOString(),
        stage:
          booking.checked_out_at || booking.status === "completed"
            ? "checked_out"
            : booking.checked_in_at
              ? "checked_in"
              : "pending",
        cancelled: false,
        payment: booking.status === "pending" ? "pending" : "paid",
      };
    });

    const log: TodayLogEntry[] = logRows
      .flatMap((row) => {
        const base = { guest: guestOf(row), room: row.courts.name };
        return [
          row.checked_in_at && {
            id: `${row.id}-in`,
            kind: "checkin" as const,
            at: row.checked_in_at.toISOString(),
            ...base,
          },
          row.checked_out_at && {
            id: `${row.id}-out`,
            kind: "checkout" as const,
            at: row.checked_out_at.toISOString(),
            ...base,
          },
        ];
      })
      .filter((entry): entry is TodayLogEntry => Boolean(entry))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 8);

    return {
      bookings: bookings.slice(0, 8),
      bookingTotal: bookings.length,
      messages: conversations.map((c) => ({
        id: c.id,
        customer: c.customers.full_name?.trim() || c.customers.phone,
        preview: c.last_message_preview ?? "",
        at: iso(c.last_message_at),
        unread: c.admin_unread,
      })),
      unreadTotal: unread._sum.admin_unread ?? 0,
      log,
    };
  }

  /** Số liệu sân cho trang Tổng quan: sân đang hiển thị, đang ẩn, chưa có giá hoặc chưa gán đối tác */
  async courtStats() {
    const live = { deleted_at: null, ...courtScope() };
    const [total, active, noPartner, noPrice] = await Promise.all([
      this.prisma.courts.count({ where: live }),
      this.prisma.courts.count({ where: { ...live, is_active: true } }),
      this.prisma.courts.count({ where: { ...live, partner_id: null } }),
      this.prisma.courts.count({
        where: { ...live, court_units: { none: { court_unit_slots: { some: {} } } } },
      }),
    ]);
    return { total, active, hidden: total - active, noPartner, noPrice };
  }
}
