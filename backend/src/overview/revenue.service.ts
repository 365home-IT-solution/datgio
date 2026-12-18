import { bookingScope, currentScope } from "../access/court-scope.js";
import { Prisma } from "../generated/prisma/client.js";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { z } from "zod";

export const REVENUE_RANGES = [
  "today",
  "yesterday",
  "7d",
  "30d",
  "90d",
  "this_month",
  "last_month",
  "year",
  "last_year",
  /** Khoảng ngày tuỳ chọn: kèm `from` và `to` (YYYY-MM-DD) */
  "custom",
] as const;
export type RevenueRange = (typeof REVENUE_RANGES)[number];

/** Số ngày tối đa của khoảng tuỳ chọn */
const MAX_CUSTOM_DAYS = 366;
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Tham số kỳ thống kê dùng chung cho Tổng quan và Báo cáo: `range` là một kỳ có sẵn, hoặc `custom` kèm `from`, `to`
 * (ngày Việt Nam, gồm cả hai đầu, không quá một năm).
 */
export const rangeQueryOf = (fallback: RevenueRange) =>
  z
    .object({
      range: z.enum(REVENUE_RANGES).default(fallback),
      from: dateText.optional(),
      to: dateText.optional(),
    })
    .superRefine((value, context) => {
      if (value.range !== "custom") return;
      const from = value.from ? Date.parse(`${value.from}T00:00:00Z`) : Number.NaN;
      const to = value.to ? Date.parse(`${value.to}T00:00:00Z`) : Number.NaN;
      if (Number.isNaN(from) || Number.isNaN(to)) {
        context.addIssue({
          code: "custom",
          message: "Khoảng ngày tuỳ chọn cần đủ từ ngày và đến ngày hợp lệ.",
        });
      } else if (to < from) {
        context.addIssue({ code: "custom", message: "Đến ngày phải sau hoặc bằng từ ngày." });
      } else if ((to - from) / 86_400_000 + 1 > MAX_CUSTOM_DAYS) {
        context.addIssue({ code: "custom", message: "Khoảng ngày tối đa là 366 ngày." });
      }
    });

export type RangeQuery = z.infer<ReturnType<typeof rangeQueryOf>>;

export type RevenueOverview = {
  range: RevenueRange;
  /** Ngày đầu và cuối của kỳ (YYYY-MM-DD, giờ Việt Nam, gồm cả hai đầu) */
  from: string;
  to: string;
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
  /** Sân thu nhiều nhất trong kỳ (cơ sở = một sân), tối đa 5 */
  topCourts: { id: number; name: string; revenue: number; orders: number }[];
  /** Khách chi nhiều nhất trong kỳ theo số điện thoại người đặt, tối đa 5 */
  topCustomers: { name: string; phone: string; revenue: number; orders: number }[];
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
export function windowOf(
  range: RevenueRange,
  now: Date,
  custom?: { from?: string; to?: string },
): Window {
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
    case "90d":
      return { since: day(-89), until: day(1), prevSince: day(-179), prevUntil: day(-89) };
    case "custom": {
      // Kỳ tuỳ chọn đã được kiểm tra ở `rangeQueryOf`; thiếu ngày thì lấy hôm nay
      const since = vnMidnight(custom?.from ?? vnDate(now));
      const until = new Date(vnMidnight(custom?.to ?? vnDate(now)).getTime() + DAY);
      const length = until.getTime() - since.getTime();
      return { since, until, prevSince: new Date(since.getTime() - length), prevUntil: since };
    }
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
    case "last_year": {
      const year = Number(vnDate(now).slice(0, 4)) - 1;
      return {
        since: vnMidnight(`${year}-01-01`),
        until: vnMidnight(`${year + 1}-01-01`),
        prevSince: vnMidnight(`${year - 1}-01-01`),
        prevUntil: vnMidnight(`${year}-01-01`),
      };
    }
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
    const keys: string[] = [];
    const [year, month] = vnDate(since).split("-").map(Number);
    for (let index = year * 12 + (month - 1); ; index++) {
      const key = `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
      if (vnMidnight(`${key}-01`) >= until) break;
      keys.push(key);
    }
    return keys;
  }
  const count = Math.round((until.getTime() - since.getTime()) / DAY);
  return Array.from({ length: count }, (_, i) => vnDate(new Date(since.getTime() + i * DAY)));
}

/** Cách chia cột: giờ cho một ngày, tháng cho cả năm hoặc kỳ dài hơn 92 ngày, còn lại là ngày */
function bucketOf(range: RevenueRange, since: Date, until: Date): RevenueOverview["bucket"] {
  if (range === "today" || range === "yesterday") return "hour";
  if (range === "year" || range === "last_year") return "month";
  if (range === "custom") {
    const days = Math.round((until.getTime() - since.getTime()) / DAY);
    return days <= 1 ? "hour" : days > 92 ? "month" : "day";
  }
  return "day";
}

/** Thống kê doanh thu và đơn đặt sân cho trang Tổng quan (đọc `court_bookings` và `court_booking_payments`) */
@Injectable()
export class RevenueService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(query: RangeQuery): Promise<RevenueOverview> {
    const now = new Date();
    const { range } = query;
    const { since, until, prevSince, prevUntil } = windowOf(range, now, query);
    const bucket = bucketOf(range, since, until);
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
    const [
      byBucket,
      prevRevenue,
      orders,
      prevOrders,
      paid,
      checkedIn,
      staying,
      checkedOut,
      topCourts,
      topCustomers,
    ] = await Promise.all([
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
      // Xếp hạng theo tiền thực thu trong kỳ (cùng cách tính doanh thu), trong phạm vi nhân viên được xem
      this.prisma.$queryRaw<{ id: bigint; name: string; revenue: number; orders: bigint }[]>`
          SELECT c.id, c.name, SUM(p.amount)::float8 AS revenue, COUNT(DISTINCT b.id) AS orders
          FROM court_booking_payments p
          JOIN court_bookings b ON b.id = p.booking_id
          JOIN courts c ON c.id = b.court_id
          WHERE p.kind = 'payment' AND p.status = 'paid'
            AND p.paid_at >= ${since} AND p.paid_at < ${until}
            ${scopeSql}
          GROUP BY c.id, c.name
          ORDER BY revenue DESC, c.name
          LIMIT 5`,
      this.prisma.$queryRaw<{ name: string; phone: string; revenue: number; orders: bigint }[]>`
          SELECT MAX(b.buyer_name) AS name, b.buyer_phone AS phone,
                 SUM(p.amount)::float8 AS revenue, COUNT(DISTINCT b.id) AS orders
          FROM court_booking_payments p
          JOIN court_bookings b ON b.id = p.booking_id
          WHERE p.kind = 'payment' AND p.status = 'paid'
            AND p.paid_at >= ${since} AND p.paid_at < ${until}
            AND b.buyer_phone IS NOT NULL AND b.buyer_phone <> ''
            ${scopeSql}
          GROUP BY b.buyer_phone
          ORDER BY revenue DESC, phone
          LIMIT 5`,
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
      from: vnDate(since),
      to: vnDate(new Date(until.getTime() - 1)),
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
      topCourts: topCourts.map((row) => ({
        id: Number(row.id),
        name: row.name,
        revenue: Math.round(Number(row.revenue)),
        orders: Number(row.orders),
      })),
      topCustomers: topCustomers.map((row) => ({
        name: row.name,
        phone: row.phone,
        revenue: Math.round(Number(row.revenue)),
        orders: Number(row.orders),
      })),
    };
  }
}
