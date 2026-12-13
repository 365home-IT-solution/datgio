import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId } from "../common/values.js";
import { zDate } from "./bookings.schemas.js";

export const waitlistBody = z.object({
  unitId: zId,
  date: zDate,
  timeSlotId: zId,
});
export type WaitlistInput = z.infer<typeof waitlistBody>;

const dateText = (value: Date) => value.toISOString().slice(0, 10);
const dateValue = (text: string) => new Date(`${text}T00:00:00Z`);

export type FreedSlot = { unitId: bigint; date: string; timeSlotId: bigint };

const fmt = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/**
 * Danh sách chờ "báo khi có chỗ trống" (như `WaitlistController` và `Order::notifyWaitlistByProduct` của 365sport). Khách đăng
 * nhập đăng ký một khung giờ của một sân chơi trong một ngày; khi khung giờ được nhả (đơn huỷ, hết hạn, đổi giờ, xoá) thì mọi
 * khách đang chờ khung đó được báo một lần bằng thông báo trong ứng dụng và đăng ký được đánh dấu đã báo.
 */
@Injectable()
export class CourtWaitlistService {
  constructor(private readonly prisma: PrismaService) {}

  /** Đăng ký chờ của tôi (chưa được báo), mới nhất trước */
  async list(customerId: string) {
    const rows = await this.prisma.court_slot_waitlists.findMany({
      where: { customer_id: customerId, notified_at: null },
      orderBy: { id: "desc" },
      include: {
        court_time_slots: true,
        court_units: { select: { name: true, courts: { select: { id: true, name: true } } } },
      },
    });
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        courtId: Number(row.court_units.courts.id),
        court: row.court_units.courts.name,
        unitId: Number(row.unit_id),
        unit: row.court_units.name,
        date: dateText(row.slot_date),
        timeSlotId: Number(row.time_slot_id),
        startMinute: row.court_time_slots.start_minute,
        endMinute: row.court_time_slots.end_minute,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }

  /** Đăng ký chờ một khung giờ; đã đăng ký rồi thì báo trùng (409) như bản cũ */
  async register(customerId: string, input: WaitlistInput) {
    const slot = await this.prisma.court_unit_slots.findUnique({
      where: {
        unit_id_time_slot_id: {
          unit_id: BigInt(input.unitId),
          time_slot_id: BigInt(input.timeSlotId),
        },
      },
      select: { id: true },
    });
    if (!slot) {
      throw apiError(404, "slot_not_found", "Khung giờ này không có ở sân chơi đã chọn.");
    }
    const where = {
      customer_id: customerId,
      unit_id: BigInt(input.unitId),
      slot_date: dateValue(input.date),
      time_slot_id: BigInt(input.timeSlotId),
      notified_at: null,
    };
    if (await this.prisma.court_slot_waitlists.findFirst({ where, select: { id: true } })) {
      throw apiError(
        409,
        "waitlist_exists",
        "Bạn đã đăng ký báo khi có chỗ trống cho khung này rồi.",
      );
    }
    const created = await this.prisma.court_slot_waitlists.create({ data: where });
    return {
      id: Number(created.id),
      message: "Đã đăng ký. Chúng tôi sẽ báo ngay khi có chỗ trống.",
    };
  }

  async remove(customerId: string, id: number) {
    const result = await this.prisma.court_slot_waitlists.deleteMany({
      where: { id: BigInt(id), customer_id: customerId },
    });
    if (result.count === 0) throw apiError(404, "waitlist_not_found", "Không tìm thấy đăng ký.");
    return { id };
  }

  /** Các khung giờ vừa nhả của những đơn đã huỷ (khung ở trạng thái huỷ), để báo người chờ */
  async freedByBookings(bookingIds: bigint[]): Promise<FreedSlot[]> {
    if (bookingIds.length === 0) return [];
    const rows = await this.prisma.court_booking_slots.findMany({
      where: { booking_id: { in: bookingIds }, status: "cancelled" },
      select: { unit_id: true, slot_date: true, time_slot_id: true },
    });
    return rows.flatMap((row) =>
      row.time_slot_id
        ? [{ unitId: row.unit_id, date: dateText(row.slot_date), timeSlotId: row.time_slot_id }]
        : [],
    );
  }

  /**
   * Báo các khách đang chờ những khung giờ vừa được nhả. Lỗi khi báo không bao giờ làm hỏng việc huỷ hoặc xoá đơn. Đánh dấu đã
   * báo trước khi tạo thông báo nên chạy lặp không báo hai lần.
   */
  async notifyFreed(slots: FreedSlot[]): Promise<number> {
    try {
      const unique = new Map(
        slots.map((slot) => [`${slot.unitId}|${slot.date}|${slot.timeSlotId}`, slot]),
      );
      let sent = 0;
      for (const slot of unique.values()) {
        const waiting = await this.prisma.court_slot_waitlists.findMany({
          where: {
            unit_id: slot.unitId,
            slot_date: dateValue(slot.date),
            time_slot_id: slot.timeSlotId,
            notified_at: null,
          },
          include: {
            customers: { select: { phone: true } },
            court_time_slots: true,
            court_units: { select: { name: true, courts: { select: { name: true } } } },
          },
        });
        for (const row of waiting) {
          const claimed = await this.prisma.court_slot_waitlists.updateMany({
            where: { id: row.id, notified_at: null },
            data: { notified_at: new Date() },
          });
          if (claimed.count === 0) continue;
          const day = slot.date.split("-").reverse().join("/");
          await this.prisma.court_booking_notifications.create({
            data: {
              customer_id: row.customer_id,
              buyer_phone: row.customers.phone ?? "",
              kind: "slot_free",
              title: "Có chỗ trống rồi",
              body: `${row.court_units.courts.name} · ${row.court_units.name} vừa trống khung ${fmt(row.court_time_slots.start_minute)} - ${fmt(row.court_time_slots.end_minute)} ngày ${day}. Đặt ngay kẻo hết.`,
            },
          });
          sent += 1;
        }
      }
      return sent;
    } catch {
      return 0;
    }
  }
}
