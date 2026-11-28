import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service.js";
import { REVENUE_RANGES, vnDate, windowOf } from "../rooms/revenue.service.js";

export const reportQuery = z.object({ range: z.enum(REVENUE_RANGES).default("7d") });
export type ReportQuery = z.infer<typeof reportQuery>;

const DAY = 86_400_000;
/** Số ngày tối đa vẫn chia theo từng ngày; dài hơn thì gộp theo tháng (như `BookingReportService`) */
const MAX_DAYS_DAILY = 62;
const PAID_STATUSES = ["confirmed", "completed"];

/**
 * Báo cáo đặt sân theo 365sport (`ReportController`): doanh thu theo từng sân, đặt sân theo thời gian và tỷ lệ huỷ, và báo
 * cáo cuối ngày. Như bản cũ, kỳ lọc theo ngày tạo đơn (`created_at`); doanh thu là tiền thực thu của đơn đã thanh toán.
 * Không có kho nên không có cột chi phí vật tư và lợi nhuận.
 */
@Injectable()
export class CourtReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private period(range: ReportQuery["range"]) {
    const { since, until } = windowOf(range, new Date());
    return {
      since,
      until,
      period: { start: vnDate(since), end: vnDate(new Date(until.getTime() - 1)) },
    };
  }

  /** Doanh số (số đơn đã thanh toán) và doanh thu (tiền đã thu) của từng sân thể thao, kèm tổng cộng */
  async revenue(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const grouped = await this.prisma.court_bookings.groupBy({
      by: ["court_id"],
      where: { created_at: { gte: since, lt: until }, status: { in: PAID_STATUSES } },
      _count: { _all: true },
      _sum: { paid_amount: true },
    });
    const courts = await this.prisma.courts.findMany({
      where: { deleted_at: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const byCourt = new Map(grouped.map((row) => [row.court_id, row]));
    const rows = courts.map((court) => {
      const row = byCourt.get(court.id);
      return {
        courtId: Number(court.id),
        courtName: court.name,
        salesCount: row?._count._all ?? 0,
        revenue: Number(row?._sum.paid_amount ?? 0),
      };
    });
    return {
      period,
      courts: rows,
      total: {
        salesCount: rows.reduce((sum, row) => sum + row.salesCount, 0),
        revenue: rows.reduce((sum, row) => sum + row.revenue, 0),
      },
    };
  }

  /** Đặt sân theo thời gian, top nhân viên tạo đơn nhiều nhất và tỷ lệ huỷ trong kỳ */
  async bookings(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const where = { created_at: { gte: since, lt: until } };
    const days = Math.max(1, Math.round((until.getTime() - since.getTime()) / DAY));
    const byMonth = days > MAX_DAYS_DAILY;

    const rows = await this.prisma.$queryRaw<{ d: string; c: number }[]>`
      SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${byMonth ? "YYYY-MM" : "YYYY-MM-DD"}) AS d,
             COUNT(*)::int AS c
      FROM court_bookings
      WHERE created_at >= ${since} AND created_at < ${until}
      GROUP BY 1`;
    const counts = new Map(rows.map((row) => [row.d, row.c]));
    const series: { date: string; count: number }[] = [];
    if (byMonth) {
      const [startYear, startMonth] = vnDate(since).split("-").map(Number);
      const [endYear, endMonth] = vnDate(new Date(until.getTime() - 1))
        .split("-")
        .map(Number);
      for (let i = startYear * 12 + startMonth - 1; i <= endYear * 12 + endMonth - 1; i++) {
        const key = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
        series.push({ date: key, count: counts.get(key) ?? 0 });
      }
    } else {
      for (let i = 0; i < days; i++) {
        const key = vnDate(new Date(since.getTime() + i * DAY));
        series.push({ date: key, count: counts.get(key) ?? 0 });
      }
    }

    const staff = await this.prisma.court_bookings.groupBy({
      by: ["created_by"],
      where: { ...where, created_by: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { created_by: "desc" } },
      take: 5,
    });
    const users = await this.prisma.users.findMany({
      where: { id: { in: staff.flatMap((row) => (row.created_by ? [row.created_by] : [])) } },
      select: { id: true, full_name: true },
    });
    const names = new Map(users.map((user) => [user.id, user.full_name]));

    const [total, expired, cancelledOther, noShow, stayed] = await Promise.all([
      this.prisma.court_bookings.count({ where }),
      this.prisma.court_bookings.count({
        where: { ...where, status: "cancelled", cancel_reason: "Quá hạn thanh toán" },
      }),
      this.prisma.court_bookings.count({
        where: {
          ...where,
          status: "cancelled",
          OR: [{ cancel_reason: null }, { cancel_reason: { not: "Quá hạn thanh toán" } }],
        },
      }),
      this.prisma.court_bookings.count({ where: { ...where, no_show_at: { not: null } } }),
      this.prisma.court_bookings.count({ where: { ...where, checked_in_at: { not: null } } }),
    ]);
    const cancelled = expired + cancelledOther;
    return {
      period,
      bookingsOverTime: series,
      topStaff: staff.map((row) => ({
        userId: row.created_by,
        name: (row.created_by && names.get(row.created_by)) || "N/A",
        bookingsCount: row._count._all,
      })),
      cancellation: {
        totalBookings: total,
        /** Đơn chờ thanh toán bị tự huỷ vì quá hạn */
        paymentExpiredCount: expired,
        /** Đơn bị huỷ vì lý do khác (khách hoặc admin huỷ, hoàn tiền thời tiết) */
        cancelledCount: cancelledOther,
        noShowCount: noShow,
        stayedCount: stayed,
        cancelledRatePct: total > 0 ? Math.round((cancelled / total) * 10_000) / 100 : 0,
      },
    };
  }

  /** Báo cáo cuối ngày: tiền thu và chi (hoàn tiền), theo phương thức, và tổng kết bán hàng trong kỳ */
  async endOfDay(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const paidAt = { gte: since, lt: until };
    const [methods, refunded, sales] = await Promise.all([
      this.prisma.court_booking_payments.groupBy({
        by: ["method"],
        where: { kind: "payment", status: "paid", paid_at: paidAt },
        _sum: { amount: true },
      }),
      this.prisma.court_booking_payments.aggregate({
        where: { kind: "refund", status: "paid", paid_at: paidAt },
        _sum: { amount: true },
      }),
      this.prisma.court_bookings.aggregate({
        where: { created_at: { gte: since, lt: until }, status: { in: PAID_STATUSES } },
        _count: { _all: true },
        _sum: { total_amount: true, paid_amount: true },
      }),
    ]);
    const sum = (method: string) =>
      Number(methods.find((row) => row.method === method)?._sum.amount ?? 0);
    const thu = methods.reduce((total, row) => total + Number(row._sum.amount ?? 0), 0);
    const chi = Number(refunded._sum.amount ?? 0);
    return {
      period,
      summary: { thu, chi, thuChi: thu - chi },
      paymentMethods: { cash: sum("cash"), transfer: sum("bank_transfer") },
      salesSummary: {
        totalOrders: sales._count._all,
        totalRevenue: Number(sales._sum.total_amount ?? 0),
        totalActualCollected: thu,
      },
    };
  }
}
