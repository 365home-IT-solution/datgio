import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, timeToText } from "./values.js";

export type CalendarSlot = {
  /** Mã ổn định trong ngày: "HH:MM-HH:MM" */
  id: string;
  start: string;
  end: string;
  /** Khung qua đêm: giờ trả sang ngày hôm sau */
  overnight: boolean;
  price: number | null;
  /** available | booked | past (đã bắt đầu, admin vẫn chọn được để nhập đơn bù) */
  status: "available" | "booked" | "past";
  /** Thời điểm nhận và trả (ISO) */
  startAt: string;
  endAt: string;
};

export type CalendarDay = { date: string; slots: CalendarSlot[] };

export type RoomCalendar = {
  room: { id: string; name: string; price: number | null };
  /** true = phòng chưa cài khung giờ riêng, đang dùng khung giờ mặc định của 365home */
  usesDefaultSlots: boolean;
  days: CalendarDay[];
};

/** Khung giờ mặc định (như bảng giá hiện hành của 365home) khi phòng chưa có khung giờ riêng */
const DEFAULT_SLOTS: [string, string][] = [
  ["10:30", "13:20"],
  ["13:50", "16:40"],
  ["17:10", "20:00"],
  ["20:30", "23:20"],
  ["23:50", "09:50"],
];

const TZ = "Asia/Ho_Chi_Minh";
const DAY = 86_400_000;

const vnDate = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);
const at = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

/**
 * Lịch trống của một phòng cho admin chọn khung giờ khi tạo booking: mỗi ngày một hàng khung giờ.
 * Khung giờ lấy từ `room_time_slots` của phòng (có thì dùng cả giá), chưa có thì dùng khung mặc định.
 * Khung "đã có khách" khi trùng giờ với đơn chưa huỷ của phòng.
 */
@Injectable()
export class RoomCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async get(roomId: string, days: number): Promise<RoomCalendar> {
    const room = await this.prisma.rooms.findFirst({
      where: { id: roomId, deleted_at: null },
      select: { id: true, name: true, price: true },
    });
    if (!room) throw apiError(404, "room_not_found", "Không tìm thấy phòng.");

    const now = new Date();
    const dates = Array.from({ length: days }, (_, i) => vnDate(new Date(now.getTime() + i * DAY)));
    const windowStart = at(dates[0], "00:00");
    const windowEnd = new Date(at(dates[dates.length - 1], "00:00").getTime() + 2 * DAY);

    const [configured, items] = await Promise.all([
      this.prisma.room_time_slots.findMany({
        where: {
          room_id: roomId,
          date: {
            gte: new Date(`${dates[0]}T00:00:00Z`),
            lte: new Date(`${dates[dates.length - 1]}T00:00:00Z`),
          },
        },
        orderBy: { checkin: "asc" },
      }),
      this.prisma.order_items.findMany({
        where: {
          room_id: roomId,
          checkin_date: { lt: windowEnd },
          checkout_date: { gt: windowStart },
          orders: { cancelled_at: null },
        },
        select: { checkin_date: true, checkout_date: true },
      }),
    ]);

    const byDate = new Map<string, typeof configured>();
    for (const row of configured) {
      if (!row.date) continue;
      const key = row.date.toISOString().slice(0, 10);
      byDate.set(key, [...(byDate.get(key) ?? []), row]);
    }

    const roomPrice = num(room.price);
    const result: CalendarDay[] = dates.map((date) => {
      const rows = byDate.get(date);
      const defs = rows?.length
        ? rows.flatMap((row) => {
            const start = timeToText(row.checkin);
            const end = timeToText(row.checkout);
            return start && end
              ? [
                  {
                    start,
                    end,
                    price: num(row.price) ?? roomPrice,
                    booked: row.status === "booked",
                  },
                ]
              : [];
          })
        : DEFAULT_SLOTS.map(([start, end]) => ({ start, end, price: roomPrice, booked: false }));

      const slots: CalendarSlot[] = defs.map((def) => {
        const overnight = def.end <= def.start;
        const startAt = at(date, def.start);
        const endAt = new Date(at(date, def.end).getTime() + (overnight ? DAY : 0));
        const taken =
          def.booked ||
          items.some(
            (item) =>
              item.checkin_date &&
              item.checkout_date &&
              item.checkin_date < endAt &&
              item.checkout_date > startAt,
          );
        return {
          id: `${def.start}-${def.end}`,
          start: def.start,
          end: def.end,
          overnight,
          price: def.price,
          status: taken ? "booked" : startAt <= now ? "past" : "available",
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
        };
      });
      return { date, slots };
    });

    return {
      room: { id: room.id, name: room.name, price: roomPrice },
      usesDefaultSlots: configured.length === 0,
      days: result,
    };
  }
}
