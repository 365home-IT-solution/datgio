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

/** Dữ liệu vận hành trong ngày cho trang Tổng quan: đặt phòng hôm nay, tin nhắn chưa đọc, nhật ký nhận / trả phòng */
@Injectable()
export class TodayService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<TodayOverview> {
    const now = new Date();
    const start = startOfVnDay(now);
    const end = new Date(start.getTime() + DAY);
    const live = { exclude_from_stats: false };

    // Đơn có phòng nhận hoặc trả trong hôm nay
    const todayItems = {
      orders: live,
      OR: [{ checkin_date: { gte: start, lt: end } }, { checkout_date: { gte: start, lt: end } }],
    };

    const [items, bookingTotal, conversations, unread, logItems] = await Promise.all([
      this.prisma.order_items.findMany({
        where: todayItems,
        orderBy: { checkin_date: "asc" },
        take: 8,
        include: {
          rooms: { select: { name: true } },
          orders: {
            select: {
              id: true,
              order_code: true,
              buyer_name: true,
              order_status: true,
              status: true,
              cancelled_at: true,
              branches: { select: { name: true } },
              customers: { select: { full_name: true } },
            },
          },
        },
      }),
      this.prisma.order_items.count({ where: todayItems }),
      this.prisma.chat_conversations.findMany({
        where: { admin_unread: { gt: 0 } },
        orderBy: { last_message_at: "desc" },
        take: 4,
        include: { customers: { select: { full_name: true, phone: true } } },
      }),
      this.prisma.chat_conversations.aggregate({ _sum: { admin_unread: true } }),
      this.prisma.order_items.findMany({
        where: {
          orders: live,
          OR: [
            { checkin_at: { gte: new Date(now.getTime() - 2 * DAY) } },
            { checkout_at: { gte: new Date(now.getTime() - 2 * DAY) } },
          ],
        },
        take: 30,
        include: {
          rooms: { select: { name: true } },
          orders: {
            select: { buyer_name: true, customers: { select: { full_name: true } } },
          },
        },
      }),
    ]);

    const guestOf = (o: {
      buyer_name: string | null;
      customers: { full_name: string | null } | null;
    }) => o.buyer_name?.trim() || o.customers?.full_name?.trim() || "Khách";

    const log: TodayLogEntry[] = logItems
      .flatMap((item) => {
        const base = {
          guest: guestOf(item.orders),
          room: item.rooms?.name ?? item.name,
        };
        return [
          item.checkin_at && {
            id: `${item.id}-in`,
            kind: "checkin" as const,
            at: item.checkin_at.toISOString(),
            ...base,
          },
          item.checkout_at && {
            id: `${item.id}-out`,
            kind: "checkout" as const,
            at: item.checkout_at.toISOString(),
            ...base,
          },
        ];
      })
      .filter((entry): entry is TodayLogEntry => Boolean(entry))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 8);

    return {
      bookings: items.map((item) => ({
        id: String(item.id),
        orderCode: item.orders.order_code,
        guest: guestOf(item.orders),
        room: item.rooms?.name ?? item.name,
        branch: item.orders.branches?.name ?? null,
        checkinAt: iso(item.checkin_date),
        checkoutAt: iso(item.checkout_date),
        stage: item.orders.order_status,
        cancelled: item.orders.cancelled_at !== null,
        payment: item.orders.status,
      })),
      bookingTotal,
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
}
