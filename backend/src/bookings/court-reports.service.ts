import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service.js";
import { REVENUE_RANGES, vnDate, windowOf } from "../overview/revenue.service.js";

export const reportQuery = z.object({ range: z.enum(REVENUE_RANGES).default("7d") });
export type ReportQuery = z.infer<typeof reportQuery>;

const DAY = 86_400_000;
/** Số ngày tối đa vẫn chia theo từng ngày; dài hơn thì gộp theo tháng (như `BookingReportService`) */
const MAX_DAYS_DAILY = 62;
const PAID_STATUSES = ["confirmed", "completed"];

/**
 * Báo cáo đặt sân theo 365sport (`ReportController`): doanh thu theo từng sân, đặt sân theo thời gian và tỷ lệ huỷ, và báo
 * cáo cuối ngày. Như bản cũ, kỳ lọc theo ngày tạo đơn (`created_at`); doanh thu là tiền thực thu của đơn đã thanh toán.
 * Chi phí vật tư là số lượng xuất kho nhân đơn giá vật tư (như `FinancialReportService` của 365sport); lợi nhuận là
 * doanh thu trừ chi phí vật tư.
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

  /** Chi phí vật tư xuất kho trong kỳ: tổng, theo nhóm vật tư và theo ngày hoặc tháng (`fmt`) */
  private async warehouseExpense(since: Date, until: Date, fmt: string) {
    const [byKey, byCategory] = await Promise.all([
      this.prisma.$queryRaw<{ d: string; amount: number }[]>`
        SELECT to_char(so.issued_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${fmt}) AS d,
               COALESCE(SUM(oi.quantity * COALESCE(wi.unit_price, 0)), 0)::float8 AS amount
        FROM warehouse_stock_out_items oi
        JOIN warehouse_stock_outs so ON so.id = oi.warehouse_stock_out_id
        JOIN warehouse_items wi ON wi.id = oi.warehouse_item_id
        WHERE so.issued_at >= ${since} AND so.issued_at < ${until}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ name: string | null; amount: number }[]>`
        SELECT wc.name AS name,
               COALESCE(SUM(oi.quantity * COALESCE(wi.unit_price, 0)), 0)::float8 AS amount
        FROM warehouse_stock_out_items oi
        JOIN warehouse_stock_outs so ON so.id = oi.warehouse_stock_out_id
        JOIN warehouse_items wi ON wi.id = oi.warehouse_item_id
        LEFT JOIN warehouse_categories wc ON wc.id = wi.warehouse_category_id
        WHERE so.issued_at >= ${since} AND so.issued_at < ${until}
        GROUP BY wc.name
        ORDER BY amount DESC`,
    ]);
    return {
      byKey: new Map(byKey.map((row) => [row.d, Number(row.amount)])),
      total: byKey.reduce((sum, row) => sum + Number(row.amount), 0),
      byCategory: byCategory.map((row) => ({
        name: row.name ?? "Chưa phân nhóm",
        amount: Math.round(Number(row.amount)),
      })),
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
    // Gói nhiều buổi đã thanh toán trong kỳ cũng là doanh thu (cùng cách tính với đối soát hoa hồng): tính theo ngày thanh
    // toán, chưa có thì theo ngày tạo; đơn dùng gói để đặt sân thì phần tiền đã nằm ở gói, không tính hai lần vì đơn đó
    // có `paid_amount` bằng 0
    const packageSales = await this.prisma.court_package_orders.groupBy({
      by: ["court_id"],
      where: {
        status: "paid",
        OR: [
          { paid_at: { gte: since, lt: until } },
          { paid_at: null, created_at: { gte: since, lt: until } },
        ],
      },
      _count: { _all: true },
      _sum: { amount: true },
    });
    const courts = await this.prisma.courts.findMany({
      where: { deleted_at: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const byCourt = new Map(grouped.map((row) => [row.court_id, row]));
    const packagesByCourt = new Map(packageSales.map((row) => [row.court_id, row]));
    const rows = courts.map((court) => {
      const row = byCourt.get(court.id);
      const pack = packagesByCourt.get(court.id);
      const bookingRevenue = Number(row?._sum.paid_amount ?? 0);
      const packageRevenue = Number(pack?._sum.amount ?? 0);
      return {
        courtId: Number(court.id),
        courtName: court.name,
        salesCount: (row?._count._all ?? 0) + (pack?._count._all ?? 0),
        bookingRevenue,
        packageRevenue,
        revenue: bookingRevenue + packageRevenue,
      };
    });
    const revenue = rows.reduce((sum, row) => sum + row.revenue, 0);
    const expense = Math.round((await this.warehouseExpense(since, until, "YYYY")).total);
    return {
      period,
      courts: rows,
      total: {
        salesCount: rows.reduce((sum, row) => sum + row.salesCount, 0),
        revenue,
        packageRevenue: rows.reduce((sum, row) => sum + row.packageRevenue, 0),
        expense,
        profit: revenue - expense,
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

  /**
   * Báo cáo khách hàng: khách mới, khách có đơn đã thanh toán, khách quay lại (từ 2 đơn), tỷ lệ khách vãng lai, top khách chi
   * tiêu nhiều nhất và số khách theo hạng thành viên.
   */
  async customers(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const where = {
      created_at: { gte: since, lt: until },
      status: { in: PAID_STATUSES },
    };
    const [created, grouped, guestOrders, tiers] = await Promise.all([
      this.prisma.customers.count({
        where: { deleted_at: null, created_at: { gte: since, lt: until } },
      }),
      this.prisma.court_bookings.groupBy({
        by: ["customer_id"],
        where: { ...where, customer_id: { not: null } },
        _count: { _all: true },
        _sum: { paid_amount: true },
        orderBy: { _sum: { paid_amount: "desc" } },
      }),
      this.prisma.court_bookings.count({ where: { ...where, customer_id: null } }),
      this.prisma.customers.groupBy({
        by: ["membership_tier_id"],
        where: { deleted_at: null },
        _count: { _all: true },
      }),
    ]);
    const top = grouped.slice(0, 10);
    const people = await this.prisma.customers.findMany({
      where: { id: { in: top.flatMap((row) => (row.customer_id ? [row.customer_id] : [])) } },
      select: { id: true, full_name: true, phone: true },
    });
    const info = new Map(people.map((person) => [person.id, person]));
    const tierRows = await this.prisma.membership_tiers.findMany({
      select: { id: true, name: true },
      orderBy: { id: "asc" },
    });
    const tierName = new Map(tierRows.map((tier) => [tier.id, tier.name]));
    const memberOrders = grouped.reduce((sum, row) => sum + row._count._all, 0);
    return {
      period,
      newCustomers: created,
      activeCustomers: grouped.length,
      repeatCustomers: grouped.filter((row) => row._count._all >= 2).length,
      repeatRatePct:
        grouped.length > 0
          ? Math.round(
              (grouped.filter((row) => row._count._all >= 2).length / grouped.length) * 10_000,
            ) / 100
          : 0,
      memberOrders,
      guestOrders,
      guestRatePct:
        memberOrders + guestOrders > 0
          ? Math.round((guestOrders / (memberOrders + guestOrders)) * 10_000) / 100
          : 0,
      topCustomers: top.map((row) => ({
        customerId: row.customer_id,
        name: (row.customer_id && info.get(row.customer_id)?.full_name) || "N/A",
        phone: (row.customer_id && info.get(row.customer_id)?.phone) || null,
        ordersCount: row._count._all,
        spent: Number(row._sum.paid_amount ?? 0),
      })),
      byTier: tiers.map((row) => ({
        tier: row.membership_tier_id
          ? (tierName.get(row.membership_tier_id) ?? "N/A")
          : "Chưa có hạng",
        customers: row._count._all,
      })),
    };
  }

  /**
   * Báo cáo sân: công suất (số khung giờ đã đặt trên số khung giờ có thể bán trong kỳ, theo ngày chơi), xếp hạng sân theo
   * doanh thu và các khung giờ được đặt nhiều nhất.
   */
  async courts(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const days = Math.max(1, Math.round((until.getTime() - since.getTime()) / DAY));
    const booked = await this.prisma.$queryRaw<{ court_id: bigint; c: number; revenue: number }[]>`
      SELECT u.court_id,
             COUNT(*)::int AS c,
             COALESCE(SUM(s.price), 0)::float8 AS revenue
      FROM court_booking_slots s
      JOIN court_bookings b ON b.id = s.booking_id
      JOIN court_units u ON u.id = s.unit_id
      WHERE s.slot_date >= ${period.start}::date AND s.slot_date <= ${period.end}::date
        AND b.status IN ('confirmed', 'completed')
      GROUP BY u.court_id`;
    const capacity = await this.prisma.$queryRaw<{ court_id: bigint; c: number }[]>`
      SELECT u.court_id, COUNT(*)::int AS c
      FROM court_unit_slots us
      JOIN court_units u ON u.id = us.unit_id
      WHERE u.is_active
      GROUP BY u.court_id`;
    const orders = await this.prisma.court_bookings.groupBy({
      by: ["court_id"],
      where: { created_at: { gte: since, lt: until }, status: { in: PAID_STATUSES } },
      _count: { _all: true },
      _sum: { paid_amount: true },
    });
    const courts = await this.prisma.courts.findMany({
      where: { deleted_at: null },
      select: { id: true, name: true },
    });
    const bookedBy = new Map(booked.map((row) => [row.court_id, row]));
    const capacityBy = new Map(capacity.map((row) => [row.court_id, row.c]));
    const orderBy = new Map(orders.map((row) => [row.court_id, row]));
    const rows = courts
      .map((court) => {
        const slots = bookedBy.get(court.id)?.c ?? 0;
        const available = (capacityBy.get(court.id) ?? 0) * days;
        const order = orderBy.get(court.id);
        return {
          courtId: Number(court.id),
          courtName: court.name,
          ordersCount: order?._count._all ?? 0,
          revenue: Number(order?._sum.paid_amount ?? 0),
          slotsBooked: slots,
          slotsAvailable: available,
          occupancyPct: available > 0 ? Math.round((slots / available) * 10_000) / 100 : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue || b.slotsBooked - a.slotsBooked)
      .map((row, index) => ({ rank: index + 1, ...row }));
    const hours = await this.prisma.$queryRaw<{ start_minute: number; c: number }[]>`
      SELECT s.start_minute, COUNT(*)::int AS c
      FROM court_booking_slots s
      JOIN court_bookings b ON b.id = s.booking_id
      WHERE s.slot_date >= ${period.start}::date AND s.slot_date <= ${period.end}::date
        AND b.status IN ('confirmed', 'completed')
      GROUP BY s.start_minute
      ORDER BY c DESC, s.start_minute
      LIMIT 5`;
    const totalBooked = rows.reduce((sum, row) => sum + row.slotsBooked, 0);
    const totalAvailable = rows.reduce((sum, row) => sum + row.slotsAvailable, 0);
    return {
      period,
      courts: rows,
      total: {
        slotsBooked: totalBooked,
        slotsAvailable: totalAvailable,
        occupancyPct:
          totalAvailable > 0 ? Math.round((totalBooked / totalAvailable) * 10_000) / 100 : 0,
      },
      peakHours: hours.map((row) => ({ startMinute: row.start_minute, slotsBooked: row.c })),
    };
  }

  /** Báo cáo lễ tân: số lượt nhận sân và trả sân của từng nhân viên, đơn vắng mặt trong kỳ */
  async reception(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const [checkIns, checkOuts, noShow] = await Promise.all([
      this.prisma.court_bookings.groupBy({
        by: ["checked_in_by"],
        where: { checked_in_at: { gte: since, lt: until } },
        _count: { _all: true },
      }),
      this.prisma.court_bookings.groupBy({
        by: ["checked_out_by"],
        where: { checked_out_at: { gte: since, lt: until } },
        _count: { _all: true },
      }),
      this.prisma.court_bookings.count({ where: { no_show_at: { gte: since, lt: until } } }),
    ]);
    const ids = [
      ...new Set([
        ...checkIns.map((r) => r.checked_in_by),
        ...checkOuts.map((r) => r.checked_out_by),
      ]),
    ].filter((id): id is string => Boolean(id));
    const users = await this.prisma.users.findMany({
      where: { id: { in: ids } },
      select: { id: true, full_name: true },
    });
    const names = new Map(users.map((user) => [user.id, user.full_name]));
    const staff = new Map<string, { name: string; checkIns: number; checkOuts: number }>();
    const slot = (id: string | null) => {
      const key = id ?? "system";
      let row = staff.get(key);
      if (!row) {
        row = {
          name: id ? (names.get(id) ?? "N/A") : "Hệ thống (tự động)",
          checkIns: 0,
          checkOuts: 0,
        };
        staff.set(key, row);
      }
      return row;
    };
    for (const row of checkIns) slot(row.checked_in_by).checkIns += row._count._all;
    for (const row of checkOuts) slot(row.checked_out_by).checkOuts += row._count._all;
    return {
      period,
      noShowCount: noShow,
      totalCheckIns: checkIns.reduce((sum, row) => sum + row._count._all, 0),
      totalCheckOuts: checkOuts.reduce((sum, row) => sum + row._count._all, 0),
      staff: [...staff.entries()]
        .map(([userId, row]) => ({ userId: userId === "system" ? null : userId, ...row }))
        .sort((a, b) => b.checkIns + b.checkOuts - (a.checkIns + a.checkOuts)),
    };
  }

  /**
   * Báo cáo tài chính: tiền thu và hoàn theo từng ngày, giảm giá đã cho, tiền còn phải thu của đơn đã xác nhận, đơn chờ
   * thanh toán và hoàn tiền đang chờ. Chi phí vật tư lấy từ phiếu xuất kho.
   */
  async finance(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const days = Math.max(1, Math.round((until.getTime() - since.getTime()) / DAY));
    const byMonth = days > MAX_DAYS_DAILY;
    const fmt = byMonth ? "YYYY-MM" : "YYYY-MM-DD";
    const flows = await this.prisma.$queryRaw<{ d: string; kind: string; amount: number }[]>`
      SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${fmt}) AS d, kind,
             COALESCE(SUM(amount), 0)::float8 AS amount
      FROM court_booking_payments
      WHERE status = 'paid' AND paid_at >= ${since} AND paid_at < ${until}
      GROUP BY 1, 2`;
    const expenses = await this.warehouseExpense(since, until, fmt);
    const key = (day: string) => flows.filter((row) => row.d === day);
    const keys: string[] = [];
    if (byMonth) {
      const [sy, sm] = vnDate(since).split("-").map(Number);
      const [ey, em] = vnDate(new Date(until.getTime() - 1))
        .split("-")
        .map(Number);
      for (let i = sy * 12 + sm - 1; i <= ey * 12 + em - 1; i++) {
        keys.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
      }
    } else {
      for (let i = 0; i < days; i++) keys.push(vnDate(new Date(since.getTime() + i * DAY)));
    }
    const series = keys.map((date) => {
      const rows = key(date);
      const thu = rows.filter((r) => r.kind === "payment").reduce((s, r) => s + r.amount, 0);
      const chi = rows.filter((r) => r.kind === "refund").reduce((s, r) => s + r.amount, 0);
      return { date, thu, chi, expense: Math.round(expenses.byKey.get(date) ?? 0) };
    });
    const inPeriod = { created_at: { gte: since, lt: until } };
    const [discounts, receivable, pending, pendingRefund] = await Promise.all([
      this.prisma.court_bookings.aggregate({
        where: { ...inPeriod, status: { in: PAID_STATUSES } },
        _sum: { promotion_discount: true, system_discount: true, coupon_discount: true },
      }),
      this.prisma.$queryRaw<{ due: number }[]>`
        SELECT COALESCE(SUM(total_amount - paid_amount), 0)::float8 AS due
        FROM court_bookings
        WHERE status = 'confirmed' AND total_amount > paid_amount
          AND created_at >= ${since} AND created_at < ${until}`,
      this.prisma.court_bookings.aggregate({
        where: { ...inPeriod, status: "pending" },
        _count: { _all: true },
        _sum: { total_amount: true },
      }),
      this.prisma.court_booking_payments.aggregate({
        where: { kind: "refund", status: "pending" },
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);
    const thu = series.reduce((sum, row) => sum + row.thu, 0);
    const chi = series.reduce((sum, row) => sum + row.chi, 0);
    return {
      period,
      summary: {
        thu,
        chi,
        net: thu - chi,
        expense: Math.round(expenses.total),
        profit: thu - Math.round(expenses.total),
      },
      expenseByCategory: expenses.byCategory,
      series,
      discounts: {
        promotion: Number(discounts._sum.promotion_discount ?? 0),
        system: Number(discounts._sum.system_discount ?? 0),
        coupon: Number(discounts._sum.coupon_discount ?? 0),
      },
      receivable: Number(receivable[0]?.due ?? 0),
      pendingBookings: {
        count: pending._count._all,
        amount: Number(pending._sum.total_amount ?? 0),
      },
      pendingRefunds: {
        count: pendingRefund._count._all,
        amount: Number(pendingRefund._sum.amount ?? 0),
      },
    };
  }

  /** Báo cáo cuối ngày: tiền thu và chi (hoàn tiền), theo phương thức, và tổng kết bán hàng trong kỳ */
  async endOfDay(query: ReportQuery) {
    const { since, until, period } = this.period(query.range);
    const paidAt = { gte: since, lt: until };
    const warehouse = await this.warehouseExpense(since, until, "YYYY");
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
      summary: {
        thu,
        chi,
        thuChi: thu - chi,
        expense: Math.round(warehouse.total),
        profit: thu - Math.round(warehouse.total),
      },
      paymentMethods: { cash: sum("cash"), transfer: sum("bank_transfer") },
      salesSummary: {
        totalOrders: sales._count._all,
        totalRevenue: Number(sales._sum.total_amount ?? 0),
        totalActualCollected: thu,
      },
    };
  }
}
