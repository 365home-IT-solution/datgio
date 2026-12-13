import { bookingScope, currentScope } from "../access/court-scope.js";
import { Prisma } from "../generated/prisma/client.js";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export const REVENUE_RANGES = [
  "today",
  "yesterday",
  "7d",
  "30d",
  "this_month",
  "last_month",
  "year",
] as const;
export type RevenueRange = (typeof REVENUE_RANGES)[number];

export type RevenueOverview = {
  range: RevenueRange;
  /** Cách chia cột biểu đồ: giờ (hôm nay, hôm qua), ngày, hoặc tháng (cả năm) */
  bucket: "hour" | "day" | "month";
  /** Doanh thu = tổng các khoản thu đã nhận (court_booking_payments loại thu, đã thanh toán) trong kỳ */
  revenue: number;
  prevRevenue: number;
  orders: number;
  prevOrders: number;
  /** Đơn đã thanh toán (đã xác nhận hoặc hoàn tất) */
  paid: number;
  checkedIn: number;
  staying: number;
  checkedOut: number;
  cancelled: number;
  prevCancelled: number;
  /** Doanh thu theo cột, giờ Việt Nam, đủ mọi cột trong kỳ, cũ → mới. `date` dạng
   *  `YYYY-MM-DD HH` (giờ), `YYYY-MM-DD` (ngày) hoặc `YYYY-MM` (tháng) */
  series: { date: string; amount: number }[];
};

const TZ = "Asia/Ho_Chi_Minh";
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Ngày ở Việt Nam dạng YYYY-MM-DD */
export const vnDate = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);

/** 00:00 của ngày Việt Nam (UTC+7, không có giờ mùa hè) */
const vnMidnight = (ymd: string) => new Date(`${ymd}T00:00:00+07:00`);

/** Ngày đầu tháng (theo giờ VN) lệch `offset` tháng so với tháng của `now` */
function monthStart(now: Date, offset: number): Date {
  const [y, m] = vnDate(now).split("-").map(Number);
  const index = y * 12 + (m - 1) + offset;
  return vnMidnight(`${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`);
}

export type Window = { since: Date; until: Date; prevSince: Date; prevUntil: Date };

/** Khoảng thời gian của kỳ và kỳ liền trước để so sánh */
export function windowOf(range: RevenueRange, now: Date): Window {
  const today = vnMidnight(vnDate(now));
  const day = (offset: number) => new Date(today.getTime() + offset * DAY);
  switch (range) {
    case "today":
      return { since: day(0), until: day(1), prevSince: day(-1), prevUntil: day(0) };
    case "yesterday":
      return { since: day(-1), until: day(0), prevSince: day(-2), prevUntil: day(-1) };
    case "7d":
      return { since: day(-6), until: day(1), prevSince: day(-13), prevUntil: day(-6) };
    case "30d":
      return { since: day(-29), until: day(1), prevSince: day(-59), prevUntil: day(-29) };
    case "this_month":
      return {
        since: monthStart(now, 0),
        until: monthStart(now, 1),
        prevSince: monthStart(now, -1),
        prevUntil: monthStart(now, 0),
      };
    case "last_month":
      return {
        since: monthStart(now, -1),
        until: monthStart(now, 0),
        prevSince: monthStart(now, -2),
        prevUntil: monthStart(now, -1),
      };
    case "year": {
      const year = Number(vnDate(now).slice(0, 4));
      return {
        since: vnMidnight(`${year}-01-01`),
        until: vnMidnight(`${year + 1}-01-01`),
        prevSince: vnMidnight(`${year - 1}-01-01`),
        prevUntil: vnMidnight(`${year}-01-01`),
      };
    }
  }
}

/** Nhãn của từng cột trong kỳ, theo thứ tự thời gian */
function bucketKeys(bucket: RevenueOverview["bucket"], since: Date, until: Date): string[] {
  if (bucket === "hour") {
    const day = vnDate(since);
    return Array.from({ length: 24 }, (_, h) => `${day} ${pad(h)}`);
  }
  if (bucket === "month") {
    const year = vnDate(since).slice(0, 4);
    return Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);
  }
  const count = Math.round((until.getTime() - since.getTime()) / DAY);
  return Array.from({ length: count }, (_, i) => vnDate(new Date(since.getTime() + i * DAY)));
}

/** Thống kê doanh thu và đơn đặt sân cho trang Tổng quan (đọc `court_bookings` và `court_booking_payments`) */
@Injectable()
export class RevenueService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(range: RevenueRange): Promise<RevenueOverview> {
    const now = new Date();
    const { since, until, prevSince, prevUntil } = windowOf(range, now);
    const bucket =
      range === "year" ? "month" : range === "today" || range === "yesterday" ? "hour" : "day";
    const format =
      bucket === "hour" ? "YYYY-MM-DD HH24" : bucket === "month" ? "YYYY-MM" : "YYYY-MM-DD";
    const created = { gte: since, lt: until };
    const previous = { gte: prevSince, lt: prevUntil };
    // Nhân viên bị giới hạn cơ sở hoặc chỉ xem đơn của mình: chỉ cộng các đơn trong phạm vi
    const scope = bookingScope();
    const { courtIds, ownOnly } = currentScope();
    const scopeSql = Prisma.sql`${
      courtIds === null ? Prisma.empty : Prisma.sql`AND b.court_id = ANY(${courtIds}::bigint[])`
    } ${ownOnly === null ? Prisma.empty : Prisma.sql`AND b.created_by = ${ownOnly}::uuid`}`;
    // Doanh thu = các khoản thu đã nhận (court_booking_payments loại thu, đã thanh toán) trong kỳ, như `KpiService` của 365sport
    // tính tiền thực thu của đơn đã thanh toán hoặc đã cọc
    const [byBucket, prevRevenue, orders, prevOrders, paid, checkedIn, staying, checkedOut] =
      await Promise.all([
        this.prisma.$queryRaw<{ d: string; total: number }[]>`
          SELECT to_char(p.paid_at AT TIME ZONE ${TZ}, ${format}) AS d,
                 SUM(p.amount)::float8 AS total
          FROM court_booking_payments p
          JOIN court_bookings b ON b.id = p.booking_id
          WHERE p.kind = 'payment' AND p.status = 'paid'
            AND p.paid_at >= ${since} AND p.paid_at < ${until}
            ${scopeSql}
          GROUP BY 1`,
        this.prisma.court_booking_payments.aggregate({
          _sum: { amount: true },
          where: { kind: "payment", status: "paid", paid_at: previous, court_bookings: scope },
        }),
        this.prisma.court_bookings.count({ where: { created_at: created, ...scope } }),
        this.prisma.court_bookings.count({ where: { created_at: previous, ...scope } }),
        this.prisma.court_bookings.count({
          where: { created_at: created, status: { in: ["confirmed", "completed"] }, ...scope },
        }),
        this.prisma.court_bookings.count({
          where: { created_at: created, checked_in_at: { not: null }, ...scope },
        }),
        this.prisma.court_bookings.count({
          where: {
            created_at: created,
            checked_in_at: { not: null },
            checked_out_at: null,
            status: { not: "completed" },
            ...scope,
          },
        }),
        this.prisma.court_bookings.count({
          where: {
            created_at: created,
            OR: [{ checked_out_at: { not: null } }, { status: "completed" }],
            ...scope,
          },
        }),
      ]);
    const [cancelled, prevCancelled] = await Promise.all([
      this.prisma.court_bookings.count({
        where: { created_at: created, status: "cancelled", ...scope },
      }),
      this.prisma.court_bookings.count({
        where: { created_at: previous, status: "cancelled", ...scope },
      }),
    ]);

    const totals = new Map(byBucket.map((row) => [row.d, row.total]));
    const series = bucketKeys(bucket, since, until).map((date) => ({
      date,
      amount: totals.get(date) ?? 0,
    }));

    return {
      range,
      bucket,
      revenue: series.reduce((sum, point) => sum + point.amount, 0),
      prevRevenue: Number(prevRevenue._sum.amount ?? 0),
      orders,
      prevOrders,
      paid,
      checkedIn,
      staying,
      checkedOut,
      cancelled,
      prevCancelled,
      series,
    };
  }
}
