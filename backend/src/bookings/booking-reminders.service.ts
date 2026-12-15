import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { dateText, dateValue, slotInstant, vietnamNow } from "./bookings.service.js";

/** Khách đã đăng nhập được nhắc nhận sân trước giờ chơi 2 giờ, khách vãng lai 5 phút (như `NotifyCheckinReminder` của 365sport) */
export const CHECKIN_REMINDER_MINUTES = { customer: 120, guest: 5 };
/** Nhắc "sắp hết giờ chơi": khách đăng nhập khi còn 15 phút, khách vãng lai 5 phút (như `NotifyBookingExpiryCommand` của 365sport) */
export const ENDING_REMINDER_MINUTES = { customer: 15, guest: 5 };
/** Báo "đã hết giờ" cho khách đăng nhập trong chừng này phút sau giờ kết thúc (quá lâu thì không báo nữa) */
export const ENDED_NOTICE_WINDOW_MINUTES = 5;
/** Nhắc sắp hết hạn thanh toán khi còn tối đa chừng này phút */
export const EXPIRY_REMINDER_MINUTES = 10;

const fmt = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

type NewNotification = {
  booking_id: bigint;
  customer_id: string | null;
  buyer_phone: string;
  kind: string;
  title: string;
  body: string;
};

/**
 * Nhắc nhở của đơn đặt sân, ghi thành thông báo trong ứng dụng (bảng `court_booking_notifications`): nhắc nhận sân và nhắc sắp hết
 * hạn thanh toán. Mỗi loại chỉ một thông báo cho mỗi đơn (ràng buộc duy nhất), nên chạy lặp hoặc nhiều tiến trình cùng chạy
 * không gửi trùng. Các kênh đẩy (Firebase, Zalo, email) sẽ đọc từ đây khi thông báo đa kênh được làm.
 */
@Injectable()
export class BookingRemindersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Một lượt: trả về số thông báo mới tạo */
  async run(now = new Date()): Promise<number> {
    return (
      (await this.checkinReminders(now)) +
      (await this.expiryReminders(now)) +
      (await this.endingReminders(now))
    );
  }

  private async insert(data: NewNotification[]): Promise<number> {
    if (data.length === 0) return 0;
    const result = await this.prisma.court_booking_notifications.createMany({
      data,
      skipDuplicates: true,
    });
    return result.count;
  }

  private async checkinReminders(now: Date): Promise<number> {
    const today = vietnamNow(now).date;
    const tomorrow = dateText(new Date(dateValue(today).getTime() + 86_400_000));
    const rows = await this.prisma.court_bookings.findMany({
      where: {
        status: "confirmed",
        checked_in_at: null,
        no_show_at: null,
        court_booking_slots: {
          some: { status: "active", slot_date: { in: [dateValue(today), dateValue(tomorrow)] } },
        },
      },
      select: {
        id: true,
        code: true,
        customer_id: true,
        buyer_phone: true,
        courts: { select: { name: true } },
        court_booking_slots: {
          where: { status: "active" },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
          take: 1,
          select: { slot_date: true, start_minute: true },
        },
      },
    });
    const data: NewNotification[] = [];
    for (const row of rows) {
      const first = row.court_booking_slots[0];
      if (!first) continue;
      const start = slotInstant(dateText(first.slot_date), first.start_minute).getTime();
      const lead = (start - now.getTime()) / 60_000;
      const window = row.customer_id
        ? CHECKIN_REMINDER_MINUTES.customer
        : CHECKIN_REMINDER_MINUTES.guest;
      if (lead < 0 || lead > window) continue;
      data.push({
        booking_id: row.id,
        customer_id: row.customer_id,
        buyer_phone: row.buyer_phone,
        kind: "checkin_reminder",
        title: "Sắp đến giờ nhận sân",
        body: `Đơn ${row.code} tại ${row.courts.name} bắt đầu lúc ${fmt(first.start_minute)}. Vui lòng đến đúng giờ và quét mã QR để nhận sân.`,
      });
    }
    return this.insert(data);
  }

  /**
   * Nhắc theo giờ kết thúc của đơn (khung giờ cuối cùng còn hiệu lực): "Sắp hết giờ sân" khi còn 15 phút (khách vãng lai 5
   * phút) và "Đã hết giờ sân" trong 5 phút sau đó (chỉ khách đăng nhập), như `lock:notify-expiry` của 365sport.
   */
  private async endingReminders(now: Date): Promise<number> {
    const today = vietnamNow(now).date;
    const yesterday = dateText(new Date(dateValue(today).getTime() - 86_400_000));
    const rows = await this.prisma.court_bookings.findMany({
      where: {
        // Đơn hoàn thành vẫn được báo "đã hết giờ" vì hệ thống tự trả sân ngay sau giờ kết thúc
        status: { in: ["confirmed", "completed"] },
        no_show_at: null,
        court_booking_slots: {
          some: { status: "active", slot_date: { in: [dateValue(yesterday), dateValue(today)] } },
        },
      },
      select: {
        id: true,
        code: true,
        customer_id: true,
        buyer_phone: true,
        status: true,
        courts: { select: { name: true } },
        court_booking_slots: {
          where: { status: "active" },
          orderBy: [{ slot_date: "desc" }, { end_minute: "desc" }],
          take: 1,
          select: { slot_date: true, end_minute: true },
        },
      },
    });
    const data: NewNotification[] = [];
    for (const row of rows) {
      const last = row.court_booking_slots[0];
      if (!last) continue;
      const end = slotInstant(dateText(last.slot_date), last.end_minute).getTime();
      const left = (end - now.getTime()) / 60_000;
      const base = {
        booking_id: row.id,
        customer_id: row.customer_id,
        buyer_phone: row.buyer_phone,
      };
      const window = row.customer_id
        ? ENDING_REMINDER_MINUTES.customer
        : ENDING_REMINDER_MINUTES.guest;
      if (row.status === "confirmed" && left > 0 && left <= window) {
        data.push({
          ...base,
          kind: "ending_soon",
          title: "Sắp hết giờ sân",
          body: `Sân ${row.courts.name} (đơn ${row.code}) sẽ hết giờ lúc ${fmt(last.end_minute)}, còn khoảng ${Math.ceil(left)} phút. Vui lòng thu dọn và trả sân đúng giờ.`,
        });
      } else if (row.customer_id && left <= 0 && left >= -ENDED_NOTICE_WINDOW_MINUTES) {
        data.push({
          ...base,
          kind: "ended",
          title: "Đã hết giờ sân",
          body: `Đơn ${row.code} tại ${row.courts.name} đã hết giờ lúc ${fmt(last.end_minute)}. Cảm ơn bạn đã chơi, hẹn gặp lại!`,
        });
      }
    }
    return this.insert(data);
  }

  private async expiryReminders(now: Date): Promise<number> {
    const rows = await this.prisma.court_bookings.findMany({
      where: {
        status: "pending",
        expires_at: { gt: now, lte: new Date(now.getTime() + EXPIRY_REMINDER_MINUTES * 60_000) },
      },
      select: { id: true, code: true, customer_id: true, buyer_phone: true },
    });
    return this.insert(
      rows.map((row) => ({
        booking_id: row.id,
        customer_id: row.customer_id,
        buyer_phone: row.buyer_phone,
        kind: "payment_expiring",
        title: "Đơn sắp hết hạn thanh toán",
        body: `Đơn ${row.code} còn ít phút để thanh toán, quá hạn khung giờ sẽ được mở lại cho người khác.`,
      })),
    );
  }

  /* ---------- Đọc ---------- */

  private dto(row: {
    id: bigint;
    kind: string;
    title: string;
    body: string;
    created_at: Date;
    read_at: Date | null;
    court_bookings: { code: string } | null;
  }) {
    return {
      id: Number(row.id),
      kind: row.kind,
      title: row.title,
      body: row.body,
      bookingCode: row.court_bookings?.code ?? null,
      createdAt: row.created_at.toISOString(),
      read: row.read_at !== null,
    };
  }

  /** Thông báo của khách đã đăng nhập, mới nhất trước, kèm số chưa đọc */
  async forCustomer(customerId: string) {
    const [rows, unread] = await Promise.all([
      this.prisma.court_booking_notifications.findMany({
        where: { customer_id: customerId },
        orderBy: { id: "desc" },
        take: 30,
        include: { court_bookings: { select: { code: true } } },
      }),
      this.prisma.court_booking_notifications.count({
        where: { customer_id: customerId, read_at: null },
      }),
    ]);
    return { items: rows.map((row) => this.dto(row)), unread };
  }

  async readAllForCustomer(customerId: string) {
    const result = await this.prisma.court_booking_notifications.updateMany({
      where: { customer_id: customerId, read_at: null },
      data: { read_at: new Date() },
    });
    return { updated: result.count };
  }

  /** Thông báo của khách vãng lai theo số điện thoại đã đặt (chỉ đơn không gắn tài khoản) */
  async forGuest(phone: string) {
    const rows = await this.prisma.court_booking_notifications.findMany({
      where: { buyer_phone: phone, customer_id: null },
      orderBy: { id: "desc" },
      take: 30,
      include: { court_bookings: { select: { code: true } } },
    });
    return {
      items: rows.map((row) => this.dto(row)),
      unread: rows.filter((row) => !row.read_at).length,
    };
  }
}
