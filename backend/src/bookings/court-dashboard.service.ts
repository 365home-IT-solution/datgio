import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { bookingScope, courtScope } from "../access/court-scope.js";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PriceLogsService } from "../courts/price-logs.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { bulkRulesSchema, fullBookingRuleSchema } from "./booking-discounts.js";
import { overlaps } from "./booking-pricing.js";
import { isBlocked } from "./court-blocks.js";
import { dateText, dateValue, slotInstant, vietnamNow } from "./bookings.service.js";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;
const NEW_MINUTES = 60;
const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export const boardDaysQuery = z.object({
  days: z.coerce.number().int().min(1).max(15).default(10),
  /** Lùi cửa sổ ngày: bắt đầu từ hôm nay cộng số ngày này (không âm, để xem tiếp ngày sau) */
  offset: z.coerce.number().int().min(0).max(180).default(0),
});
export const statsQuery = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});
const cellBody = z.object({
  timeSlotId: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const blockBody = z.object({ slots: z.array(cellBody).min(1).max(300) });
export const descriptionBody = z.object({
  description: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").nullish(),
});
export const pricingBody = z.object({
  fullBookingDiscount: fullBookingRuleSchema.nullable(),
  bulkDiscountRules: bulkRulesSchema,
  slots: z
    .array(
      z.object({
        id: z.number().int().positive(),
        price: z.number().int().min(0).max(1_000_000_000),
        promotionIds: z.array(z.number().int().positive()).max(30),
      }),
    )
    .max(60),
});

const addDays = (date: string, days: number) =>
  new Date(dateValue(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const clock = (minute: number) => {
  const wrapped = minute > 1440 ? minute - 1440 : minute;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};
const rangeLabel = (start: number, end: number) => `${clock(start)} - ${clock(end)}`;

const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Hoàn thành",
  cancelled: "Đã huỷ",
  no_show: "Vắng mặt",
};
const PROMOTION_TYPE: Record<string, string> = {
  percentage: "Giảm %",
  fixed: "Giảm tiền",
  increase_percentage: "Tăng %",
  increase_fixed: "Tăng tiền",
};

type SlotRow = {
  slot_date: Date;
  start_minute: number;
  end_minute: number;
};

/** Dòng lưu theo (ngày, phút) quy về trục phút của `date`: hôm trước lùi 1440 (qua đêm), hôm sau tiến 1440 */
function onAxis<T extends SlotRow>(rows: T[], date: string): T[] {
  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const out: T[] = [];
  for (const row of rows) {
    const day = dateText(row.slot_date);
    const offset = day === date ? 0 : day === prev ? -1440 : day === next ? 1440 : null;
    if (offset === null) continue;
    out.push({
      ...row,
      start_minute: row.start_minute + offset,
      end_minute: row.end_minute + offset,
    });
  }
  return out;
}

const hasBlockedDate = (value: Prisma.JsonValue, date: string) =>
  Array.isArray(value) && (value as string[]).includes(date);

/**
 * Khối "Tình trạng sân" ở Tổng quan (như `RoomCardsService` và view Lịch của 365sport): đơn theo từng sân chơi, lưới ngày ×
 * khung giờ nhiều sân của một cơ sở, khoá và mở khoá khung giờ, xem nhanh đơn, thống kê và giá của sân chơi.
 */
@Injectable()
export class CourtDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly priceLogs: PriceLogsService,
  ) {}

  /* ---------------- Danh sách đơn theo sân chơi ---------------- */

  async overview() {
    const now = new Date();
    const today = vietnamNow(now).date;
    const courts = await this.prisma.courts.findMany({
      where: { deleted_at: null, is_active: true, AND: [courtScope()] },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        court_units: {
          where: { is_active: true },
          orderBy: [{ sort_order: "asc" }, { id: "asc" }],
          select: { id: true, name: true },
        },
      },
    });
    const unitIds = courts.flatMap((court) => court.court_units.map((unit) => unit.id));

    const slots = unitIds.length
      ? await this.prisma.court_booking_slots.findMany({
          where: {
            unit_id: { in: unitIds },
            status: "active",
            court_bookings: { status: { in: ["pending", "confirmed"] }, ...bookingScope() },
            OR: [
              { slot_date: { gte: dateValue(today), lte: dateValue(addDays(today, WINDOW_DAYS)) } },
              // Khung qua đêm của hôm qua còn chiếm đầu ngày hôm nay
              { slot_date: dateValue(addDays(today, -1)), end_minute: { gt: 1440 } },
              // Đơn chờ thanh toán còn treo ở ngày đã qua vẫn phải thấy để xử lý
              {
                slot_date: { lt: dateValue(today), gte: dateValue(addDays(today, -60)) },
                court_bookings: { status: "pending" },
              },
            ],
          },
          include: {
            court_bookings: {
              select: {
                id: true,
                code: true,
                status: true,
                buyer_name: true,
                buyer_phone: true,
                total_amount: true,
                created_at: true,
                description: true,
              },
            },
          },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
        })
      : [];

    const newSince = now.getTime() - NEW_MINUTES * 60_000;
    type Entry = ReturnType<CourtDashboardService["entry"]>;
    const byUnit = new Map<string, Map<string, (typeof slots)[number][]>>();
    for (const slot of slots) {
      const unit = byUnit.get(String(slot.unit_id)) ?? new Map<string, (typeof slots)[number][]>();
      const list = unit.get(String(slot.booking_id)) ?? [];
      list.push(slot);
      unit.set(String(slot.booking_id), list);
      byUnit.set(String(slot.unit_id), unit);
    }

    const SEGMENT_ORDER = { active: 0, today: 1, upcoming: 2, overdue: 3 } as const;
    const unitsOut = courts.flatMap((court) =>
      court.court_units.map((unit) => {
        const orders: Entry[] = [...(byUnit.get(String(unit.id))?.values() ?? [])]
          .map((group) => this.entry(group, now, today, newSince))
          .sort((a, b) => SEGMENT_ORDER[a.segment] - SEGMENT_ORDER[b.segment]);
        const count = (segment: Entry["segment"]) =>
          orders.filter((order) => order.segment === segment).length;
        return {
          id: Number(unit.id),
          name: unit.name,
          courtId: Number(court.id),
          courtName: court.name,
          orders,
          activeCount: count("active"),
          todayCount: count("today"),
          upcomingCount: count("upcoming"),
          overdueCount: count("overdue"),
          hasNew: orders.some((order) => order.isNew),
          latestAt: Math.max(0, ...orders.map((order) => Date.parse(order.createdAt ?? "") || 0)),
        };
      }),
    );
    unitsOut.sort(
      (a, b) =>
        b.activeCount - a.activeCount ||
        b.todayCount - a.todayCount ||
        Number(b.hasNew) - Number(a.hasNew) ||
        b.orders.length - a.orders.length ||
        b.latestAt - a.latestAt,
    );

    const courtsOut = courts
      .map((court) => {
        const own = unitsOut.filter((unit) => unit.courtId === Number(court.id));
        return {
          id: Number(court.id),
          name: court.name,
          unitCount: court.court_units.length,
          orderCount: own.reduce((sum, unit) => sum + unit.orders.length, 0),
          newCount: own.filter((unit) => unit.hasNew).length,
          activeCount: own.reduce((sum, unit) => sum + unit.activeCount, 0),
          todayCount: own.reduce((sum, unit) => sum + unit.todayCount, 0),
          upcomingCount: own.reduce((sum, unit) => sum + unit.upcomingCount, 0),
          overdueCount: own.reduce((sum, unit) => sum + unit.overdueCount, 0),
        };
      })
      .sort(
        (a, b) =>
          b.activeCount - a.activeCount ||
          b.newCount - a.newCount ||
          b.orderCount - a.orderCount ||
          a.name.localeCompare(b.name, "vi"),
      );

    const sum = (pick: (unit: (typeof unitsOut)[number]) => number) =>
      unitsOut.reduce((total, unit) => total + pick(unit), 0);
    return {
      today,
      courts: courtsOut,
      units: unitsOut.map((unit) => ({
        id: unit.id,
        name: unit.name,
        courtId: unit.courtId,
        courtName: unit.courtName,
        orders: unit.orders,
        activeCount: unit.activeCount,
        todayCount: unit.todayCount,
        upcomingCount: unit.upcomingCount,
        overdueCount: unit.overdueCount,
      })),
      totals: {
        units: unitsOut.length,
        orders: sum((unit) => unit.orders.length),
        active: sum((unit) => unit.activeCount),
        today: sum((unit) => unit.todayCount),
        upcoming: sum((unit) => unit.upcomingCount),
        overdue: sum((unit) => unit.overdueCount),
      },
    };
  }

  /** Một đơn trên một sân chơi: gom các khung giờ của đơn ở sân đó, tính nhóm thời gian như 365sport */
  private entry(
    group: {
      slot_date: Date;
      start_minute: number;
      end_minute: number;
      court_bookings: {
        id: bigint;
        code: string;
        status: string;
        buyer_name: string;
        buyer_phone: string;
        total_amount: bigint;
        created_at: Date | null;
        description: string | null;
      };
    }[],
    now: Date,
    today: string,
    newSince: number,
  ) {
    const booking = group[0].court_bookings;
    const ranges = group.map((slot) => {
      const date = dateText(slot.slot_date);
      return {
        date,
        startMinute: slot.start_minute,
        endMinute: slot.end_minute,
        start: slotInstant(date, slot.start_minute),
        end: slotInstant(date, slot.end_minute),
      };
    });
    const anyActive = ranges.some((range) => range.start <= now && range.end >= now);
    const allOver = ranges.every((range) => range.end < now);
    const anyToday = ranges.some((range) => range.date === today);
    const segment = anyActive
      ? ("active" as const)
      : allOver
        ? ("overdue" as const)
        : anyToday
          ? ("today" as const)
          : ("upcoming" as const);
    const first = ranges[0];
    const tomorrow = addDays(today, 1);
    const checkin =
      first.date === today
        ? "Hôm nay"
        : first.date === tomorrow
          ? "Ngày mai"
          : `${first.date.slice(8, 10)}/${first.date.slice(5, 7)}`;
    const labels = [
      ...new Set(ranges.map((range) => rangeLabel(range.startMinute, range.endMinute))),
    ];
    return {
      bookingId: Number(booking.id),
      code: booking.code,
      buyerName: booking.buyer_name,
      buyerPhone: booking.buyer_phone,
      status: booking.status,
      statusLabel: STATUS_LABEL[booking.status] ?? booking.status,
      segment,
      checkin,
      slotCount: ranges.length,
      slotLabels: labels.join(", "),
      slotRanges: ranges.map((range) => ({
        date: range.date,
        startMinute: range.startMinute,
        endMinute: range.endMinute,
      })),
      amount: Number(booking.total_amount),
      createdAt: booking.created_at?.toISOString() ?? null,
      isNew: booking.created_at !== null && booking.created_at.getTime() >= newSince,
      hasNote: Boolean(booking.description?.trim()),
    };
  }

  /* ---------------- Lưới ngày × khung giờ của một cơ sở ---------------- */

  async grid(user: AuthUser, courtId: number, days: number, offset = 0) {
    const now = new Date();
    const clockNow = vietnamNow(now);
    const court = await this.prisma.courts.findFirst({
      where: { id: BigInt(courtId), deleted_at: null, is_active: true },
      select: { id: true, name: true, partner_id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");

    const dates = Array.from({ length: days }, (_, index) =>
      addDays(clockNow.date, offset + index),
    );
    const units = await this.prisma.court_units.findMany({
      where: { court_id: court.id, is_active: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
      include: { court_unit_slots: { include: { court_time_slots: true } } },
    });
    const unitIds = units.map((unit) => unit.id);
    const range = {
      slot_date: {
        gte: dateValue(addDays(dates[0], -1)),
        lte: dateValue(addDays(dates[dates.length - 1], 1)),
      },
    };
    const [booked, holds, blocks, promos] = unitIds.length
      ? await Promise.all([
          this.prisma.court_booking_slots.findMany({
            where: { unit_id: { in: unitIds }, status: "active", ...range },
            include: {
              court_bookings: {
                select: {
                  id: true,
                  status: true,
                  buyer_name: true,
                  description: true,
                  checked_out_at: true,
                },
              },
            },
          }),
          this.prisma.court_slot_holds.findMany({
            where: { unit_id: { in: unitIds }, expires_at: { gte: now }, ...range },
          }),
          this.prisma.court_slot_blocks.findMany({
            where: {
              court_id: court.id,
              date_from: { lte: dateValue(dates[dates.length - 1]) },
              date_to: { gte: dateValue(dates[0]) },
            },
          }),
          this.activePromotions(unitIds, court.partner_id, now),
        ])
      : [[], [], [], new Set<string>()];

    const holderKey = `${user.kind}:${user.id}`;
    const otherHolders = [
      ...new Set(holds.filter((h) => h.holder_key !== holderKey).map((h) => h.holder_key)),
    ];
    const adminIds = otherHolders
      .filter((key) => key.startsWith("admin:"))
      .map((key) => key.slice(6));
    const people = adminIds.length
      ? await this.prisma.users.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, full_name: true, email: true },
        })
      : [];
    const holderName = (key: string) => {
      if (key.startsWith("admin:")) {
        const found = people.find((person) => person.id === key.slice(6));
        return found?.full_name ?? found?.email ?? "Admin khác";
      }
      return key.startsWith("customer:") ? "Khách đang chọn" : "Người khác";
    };

    return {
      court: { id: Number(court.id), name: court.name },
      today: clockNow.date,
      dates: dates.map((date) => ({
        iso: date,
        label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        dow: DOW[new Date(`${date}T00:00:00Z`).getUTCDay()],
        isToday: date === clockNow.date,
      })),
      units: units.map((unit) => {
        const rows = unit.court_unit_slots
          .map((row) => row.court_time_slots)
          .sort((a, b) => a.start_minute - b.start_minute || a.end_minute - b.end_minute);
        const unitBooked = booked.filter((slot) => slot.unit_id === unit.id);
        const unitHolds = holds.filter((hold) => hold.unit_id === unit.id);
        const cells: Record<string, unknown> = {};
        for (const row of rows) {
          const link = unit.court_unit_slots.find((item) => item.time_slot_id === row.id);
          for (const date of dates) {
            const key = `${row.id}|${date}`;
            const match = onAxis(unitBooked, date).find((slot) =>
              overlaps(row.start_minute, row.end_minute, slot.start_minute, slot.end_minute),
            );
            if (match) {
              const booking = match.court_bookings;
              const ended = slotInstant(date, row.end_minute) < now;
              cells[key] = {
                kind: "booked",
                bookingId: Number(booking.id),
                status: booking.status,
                statusLabel: STATUS_LABEL[booking.status] ?? booking.status,
                buyerName: booking.buyer_name,
                hasNote: Boolean(booking.description?.trim()),
                isOverdue:
                  ended && booking.status === "confirmed" && booking.checked_out_at === null,
              };
              continue;
            }
            if (isBlocked(blocks, unit.id, date, row.start_minute, row.end_minute)) {
              cells[key] = { kind: "blocked", byRange: true };
              continue;
            }
            if (link && hasBlockedDate(link.blocked_dates, date)) {
              cells[key] = { kind: "blocked", byRange: false };
              continue;
            }
            if (
              date < clockNow.date ||
              (date === clockNow.date && row.end_minute <= clockNow.minute)
            ) {
              cells[key] = { kind: "past" };
              continue;
            }
            const hold = onAxis(unitHolds, date).find((item) =>
              overlaps(row.start_minute, row.end_minute, item.start_minute, item.end_minute),
            );
            if (hold) {
              cells[key] =
                hold.holder_key === holderKey
                  ? { kind: "held_mine", holdId: Number(hold.id) }
                  : { kind: "held_other", heldBy: holderName(hold.holder_key) };
              continue;
            }
            cells[key] = { kind: "free" };
          }
        }
        return {
          id: Number(unit.id),
          name: unit.name,
          rows: rows.map((row) => ({
            id: Number(row.id),
            startMinute: row.start_minute,
            endMinute: row.end_minute,
            label: row.label?.trim() || rangeLabel(row.start_minute, row.end_minute),
            overnight: row.end_minute > 1440,
            hasDiscount: promos.has(`${unit.id}|${row.id}`),
          })),
          cells,
        };
      }),
    };
  }

  /** Khung giờ (sân chơi|khung) đang có khuyến mãi hiệu lực lúc `now` */
  private async activePromotions(unitIds: bigint[], partnerId: string | null, now: Date) {
    const links = await this.prisma.court_promotion_slots.findMany({
      where: {
        unit_id: { in: unitIds },
        court_promotions: {
          is_active: true,
          start_at: { lte: now },
          end_at: { gte: now },
          OR: [{ partner_id: null }, ...(partnerId ? [{ partner_id: partnerId }] : [])],
        },
      },
      select: { unit_id: true, time_slot_id: true },
    });
    return new Set(links.map((link) => `${link.unit_id}|${link.time_slot_id}`));
  }

  /* ---------------- Khoá và mở khoá khung giờ ---------------- */

  private async unitOf(unitId: number) {
    const unit = await this.prisma.court_units.findFirst({
      where: { id: BigInt(unitId), is_active: true, courts: { deleted_at: null } },
      include: {
        court_unit_slots: true,
        courts: { select: { id: true, name: true, partner_id: true } },
      },
    });
    if (!unit) throw apiError(404, "unit_not_found", "Không tìm thấy sân chơi.");
    return unit;
  }

  /**
   * Khoá dài hạn các ô đã chọn (như BlockTimeslotModal của 365sport): thêm ngày vào `blocked_dates` của khung giờ, khách không
   * đặt được và lịch hiện ô khoá. Ô đã có đơn hoặc đang bị người khác giữ thì từ chối cả lượt, không khoá dở dang.
   */
  async block(user: AuthUser, unitId: number, input: z.infer<typeof blockBody>) {
    const unit = await this.unitOf(unitId);
    const now = new Date();
    const today = vietnamNow(now).date;
    const wanted = this.group(unit, input.slots, today);
    const slotRows = await this.prisma.court_time_slots.findMany({
      where: { id: { in: [...wanted.keys()].map(BigInt) } },
    });
    const dates = [...new Set(input.slots.map((slot) => slot.date))];
    const [booked, holds] = await Promise.all([
      this.prisma.court_booking_slots.findMany({
        where: {
          unit_id: unit.id,
          status: "active",
          slot_date: {
            gte: dateValue(addDays(dates.sort()[0], -1)),
            lte: dateValue(addDays(dates[dates.length - 1], 1)),
          },
        },
        select: { slot_date: true, start_minute: true, end_minute: true },
      }),
      this.prisma.court_slot_holds.findMany({
        where: { unit_id: unit.id, expires_at: { gte: now } },
      }),
    ]);
    const mine = `${user.kind}:${user.id}`;
    for (const [slotId, days] of wanted) {
      const slot = slotRows.find((row) => String(row.id) === slotId)!;
      for (const date of days) {
        if (
          onAxis(booked, date).some((b) =>
            overlaps(slot.start_minute, slot.end_minute, b.start_minute, b.end_minute),
          )
        ) {
          throw apiError(
            409,
            "slot_booked",
            `Khung ${rangeLabel(slot.start_minute, slot.end_minute)} ngày ${date} đã có đơn, không khoá được.`,
          );
        }
        if (
          onAxis(holds, date).some(
            (h) =>
              h.holder_key !== mine &&
              overlaps(slot.start_minute, slot.end_minute, h.start_minute, h.end_minute),
          )
        ) {
          throw apiError(
            409,
            "slot_held",
            `Khung ${rangeLabel(slot.start_minute, slot.end_minute)} ngày ${date} đang có người khác chọn.`,
          );
        }
      }
    }
    await this.prisma.$transaction(async (tx) => {
      for (const [slotId, days] of wanted) {
        const link = unit.court_unit_slots.find((row) => String(row.time_slot_id) === slotId)!;
        const merged = [...new Set([...this.dateList(link.blocked_dates), ...days])].sort();
        if (merged.length > 1000)
          throw apiError(400, "too_many_blocks", "Một khung giờ chỉ khoá tối đa 1000 ngày.");
        await tx.court_unit_slots.update({
          where: { id: link.id },
          data: { blocked_dates: merged, updated_at: new Date() },
        });
      }
      // Ô vừa khoá thì bỏ giữ chỗ của chính người khoá
      await tx.court_slot_holds.deleteMany({
        where: {
          unit_id: unit.id,
          holder_key: mine,
          OR: input.slots.flatMap((cell) => {
            const slot = slotRows.find((row) => Number(row.id) === cell.timeSlotId);
            return slot
              ? [
                  {
                    slot_date: dateValue(cell.date),
                    start_minute: slot.start_minute,
                    end_minute: slot.end_minute,
                  },
                ]
              : [];
          }),
        },
      });
    });
    return { ok: true, count: input.slots.length };
  }

  async unblock(unitId: number, input: z.infer<typeof blockBody>) {
    const unit = await this.unitOf(unitId);
    const wanted = this.group(unit, input.slots, null);
    await this.prisma.$transaction(async (tx) => {
      for (const [slotId, days] of wanted) {
        const link = unit.court_unit_slots.find((row) => String(row.time_slot_id) === slotId)!;
        const remain = this.dateList(link.blocked_dates).filter((day) => !days.includes(day));
        await tx.court_unit_slots.update({
          where: { id: link.id },
          data: { blocked_dates: remain, updated_at: new Date() },
        });
      }
    });
    return { ok: true, count: input.slots.length };
  }

  private dateList(value: Prisma.JsonValue): string[] {
    return Array.isArray(value) ? (value as string[]) : [];
  }

  /** Gom các ô theo khung giờ; kiểm tra khung thuộc sân chơi này và (khi khoá) ngày không ở quá khứ */
  private group(
    unit: { court_unit_slots: { time_slot_id: bigint }[] },
    cells: { timeSlotId: number; date: string }[],
    today: string | null,
  ) {
    const out = new Map<string, string[]>();
    for (const cell of cells) {
      if (!unit.court_unit_slots.some((row) => Number(row.time_slot_id) === cell.timeSlotId)) {
        throw apiError(400, "slot_not_in_unit", "Có khung giờ không thuộc sân chơi này.");
      }
      if (today !== null && cell.date < today) {
        throw apiError(400, "date_past", "Không khoá được ngày đã qua.");
      }
      const key = String(cell.timeSlotId);
      out.set(key, [...(out.get(key) ?? []), cell.date]);
    }
    return out;
  }

  /* ---------------- Thông tin nhanh và ghi chú đơn ---------------- */

  async quickInfo(id: number) {
    const booking = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      include: {
        courts: { select: { name: true } },
        court_booking_slots: {
          where: { status: "active" },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
          include: { court_units: { select: { name: true } } },
        },
      },
    });
    if (!booking) throw apiError(404, "booking_not_found", "Không tìm thấy đơn.");
    const total = Number(booking.total_amount);
    const paid = Number(booking.paid_amount);
    return {
      id: Number(booking.id),
      code: booking.code,
      status: booking.status,
      statusLabel: STATUS_LABEL[booking.status] ?? booking.status,
      courtName: booking.courts.name,
      buyerName: booking.buyer_name,
      buyerPhone: booking.buyer_phone,
      description: booking.description,
      teamName: booking.team_name,
      totalAmount: total,
      paidAmount: paid,
      remaining: Math.max(0, total - paid),
      couponDiscount: Number(booking.coupon_discount),
      promotionDiscount: Number(booking.promotion_discount),
      systemDiscount: Number(booking.system_discount),
      extraAmount: Number(booking.extra_amount),
      slots: booking.court_booking_slots.map((slot) => ({
        unitName: slot.court_units.name,
        date: dateText(slot.slot_date),
        startMinute: slot.start_minute,
        endMinute: slot.end_minute,
        price: Number(slot.price),
      })),
    };
  }

  async setDescription(id: number, body: z.infer<typeof descriptionBody>) {
    const found = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "booking_not_found", "Không tìm thấy đơn.");
    const description = body.description?.trim() || null;
    await this.prisma.court_bookings.update({
      where: { id: found.id },
      data: { description, updated_at: new Date() },
    });
    return { ok: true, description };
  }

  /* ---------------- Thống kê sân chơi ---------------- */

  async stats(unitId: number, yearInput?: number) {
    const unit = await this.unitOf(unitId);
    const year = yearInput ?? Number(vietnamNow().date.slice(0, 4));
    const slots = await this.prisma.court_booking_slots.findMany({
      where: {
        unit_id: unit.id,
        status: "active",
        court_bookings: { status: { in: ["confirmed", "completed"] } },
      },
      select: {
        booking_id: true,
        slot_date: true,
        start_minute: true,
        end_minute: true,
        price: true,
      },
    });
    const monthly = Array.from({ length: 12 }, () => 0);
    const years = new Set<number>([year]);
    const frequency = new Map<string, number>();
    let total = 0;
    for (const slot of slots) {
      const day = dateText(slot.slot_date);
      const price = Number(slot.price);
      total += price;
      const slotYear = Number(day.slice(0, 4));
      years.add(slotYear);
      if (slotYear === year) monthly[Number(day.slice(5, 7)) - 1] += price;
      const label = rangeLabel(slot.start_minute, slot.end_minute);
      frequency.set(label, (frequency.get(label) ?? 0) + 1);
    }
    return {
      unitId: Number(unit.id),
      unitName: unit.name,
      courtName: unit.courts.name,
      totalRevenue: total,
      totalOrders: new Set(slots.map((slot) => String(slot.booking_id))).size,
      year,
      availableYears: [...years].sort((a, b) => b - a),
      monthly,
      slotFrequency: [...frequency.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    };
  }

  /* ---------------- Giá sân ---------------- */

  private async promotionOptions(partnerId: string | null, linkedIds: bigint[]) {
    return this.prisma.court_promotions.findMany({
      where: {
        OR: [
          { is_active: true, partner_id: null },
          ...(partnerId ? [{ is_active: true, partner_id: partnerId }] : []),
          ...(linkedIds.length ? [{ id: { in: linkedIds } }] : []),
        ],
      },
      orderBy: { name: "asc" },
    });
  }

  async pricing(unitId: number) {
    const unit = await this.unitOf(unitId);
    const links = await this.prisma.court_promotion_slots.findMany({
      where: { unit_id: unit.id },
      include: { court_promotions: true },
    });
    const times = await this.prisma.court_time_slots.findMany({
      where: { id: { in: unit.court_unit_slots.map((row) => row.time_slot_id) } },
    });
    const options = await this.promotionOptions(
      unit.courts.partner_id,
      links.map((link) => link.promotion_id),
    );
    const now = new Date();
    return {
      unit: {
        id: Number(unit.id),
        name: unit.name,
        courtId: Number(unit.courts.id),
        courtName: unit.courts.name,
      },
      fullBookingDiscount: unit.full_booking_discount,
      bulkDiscountRules: bulkRulesSchema.safeParse(unit.bulk_discount_rules ?? []).data ?? [],
      slots: unit.court_unit_slots
        .map((row) => ({ row, time: times.find((time) => time.id === row.time_slot_id)! }))
        .sort(
          (a, b) =>
            a.time.start_minute - b.time.start_minute || a.time.end_minute - b.time.end_minute,
        )
        .map(({ row, time }) => ({
          id: Number(time.id),
          label: time.label?.trim() || rangeLabel(time.start_minute, time.end_minute),
          overnight: time.end_minute > 1440,
          price: Number(row.price),
          promotions: links
            .filter((link) => link.time_slot_id === time.id)
            .map((link) => {
              const promo = link.court_promotions;
              return {
                id: Number(promo.id),
                name: promo.name,
                typeLabel: PROMOTION_TYPE[promo.type] ?? promo.type,
                isPercent: promo.type.endsWith("percentage"),
                value: Number(promo.value),
                startAt: promo.start_at.toISOString(),
                endAt: promo.end_at.toISOString(),
                isActive: promo.is_active,
                isCurrent: promo.is_active && promo.start_at <= now && promo.end_at >= now,
              };
            }),
        })),
      availablePromotions: options.map((promo) => ({ id: Number(promo.id), name: promo.name })),
    };
  }

  async savePricing(user: AuthUser, unitId: number, body: z.infer<typeof pricingBody>) {
    const unit = await this.unitOf(unitId);
    const own = new Set(unit.court_unit_slots.map((row) => Number(row.time_slot_id)));
    const seen = new Set<number>();
    for (const slot of body.slots) {
      if (!own.has(slot.id))
        throw apiError(400, "slot_not_in_unit", "Có khung giờ không thuộc sân chơi này.");
      if (seen.has(slot.id)) throw apiError(400, "slot_duplicate", "Có khung giờ bị gửi hai lần.");
      seen.add(slot.id);
    }
    const links = await this.prisma.court_promotion_slots.findMany({ where: { unit_id: unit.id } });
    const allowed = await this.promotionOptions(
      unit.courts.partner_id,
      links.map((link) => link.promotion_id),
    );
    const allowedIds = new Set(allowed.map((promo) => Number(promo.id)));
    for (const slot of body.slots) {
      if (slot.promotionIds.some((id) => !allowedIds.has(id))) {
        throw apiError(400, "promotion_not_allowed", "Có khuyến mãi không dùng được cho sân này.");
      }
    }

    const times = await this.prisma.court_time_slots.findMany({
      where: { id: { in: [...own].map(BigInt) } },
    });
    const logged = (prices: Map<number, number>) =>
      times
        .map((time) => ({
          startMinute: time.start_minute,
          endMinute: time.end_minute,
          label: time.label,
          price: prices.get(Number(time.id)) ?? 0,
        }))
        .sort((a, b) => a.startMinute - b.startMinute);
    const before = new Map(
      unit.court_unit_slots.map((row) => [Number(row.time_slot_id), Number(row.price)]),
    );
    const after = new Map(before);

    await this.prisma.$transaction(async (tx) => {
      await tx.court_units.update({
        where: { id: unit.id },
        data: {
          full_booking_discount: body.fullBookingDiscount,
          bulk_discount_rules: body.bulkDiscountRules.length
            ? body.bulkDiscountRules
            : (null as unknown as Prisma.InputJsonValue),
          updated_at: new Date(),
        },
      });
      for (const slot of body.slots) {
        after.set(slot.id, slot.price);
        const row = unit.court_unit_slots.find((item) => Number(item.time_slot_id) === slot.id)!;
        if (Number(row.price) !== slot.price) {
          await tx.court_unit_slots.update({
            where: { id: row.id },
            data: { price: BigInt(slot.price), updated_at: new Date() },
          });
        }
        await tx.court_promotion_slots.deleteMany({
          where: { unit_id: unit.id, time_slot_id: BigInt(slot.id) },
        });
        if (slot.promotionIds.length) {
          await tx.court_promotion_slots.createMany({
            data: [...new Set(slot.promotionIds)].map((promotionId) => ({
              promotion_id: BigInt(promotionId),
              unit_id: unit.id,
              time_slot_id: BigInt(slot.id),
            })),
          });
        }
      }
    });
    await this.priceLogs.record({
      courtId: unit.court_id,
      unitId: unit.id,
      source: "manual",
      oldSlots: logged(before),
      newSlots: logged(after),
      userId: user.id,
    });
    return this.pricing(unitId);
  }
}
