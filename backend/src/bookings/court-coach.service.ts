import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { slugify } from "../common/values.js";

type Db = Prisma.TransactionClient;
type Row = Prisma.court_coachesGetPayload<Record<string, never>>;

/** Thời điểm (UTC) của `minute` trong ngày `date` theo giờ Việt Nam (không import từ bookings.service để tránh vòng) */
const slotInstant = (date: string, minute: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + minute * 60_000 - 7 * 3_600_000);

const text = (max: number) => z.string().trim().max(max);

/** Thêm hoặc sửa HLV (như CoachController của 365sport) */
export const coachBody = z.object({
  courtId: z.number().int().positive(),
  name: text(255).min(2, "Nhập tên huấn luyện viên."),
  phone: text(20).nullish(),
  email: text(255).email("Email không hợp lệ.").or(z.literal("")).nullish(),
  photo: text(500).nullish(),
  specialties: text(500).nullish(),
  certifications: text(500).nullish(),
  bio: text(5000).nullish(),
  yearsExperience: z.number().int().min(0).max(80).default(0),
  hourlyRate: z.number().int().min(0).max(1e9),
  isActive: z.boolean().default(true),
});
export type CoachBody = z.infer<typeof coachBody>;

export const coachListQuery = z.object({
  courtId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  active: z.enum(["1", "0"]).optional(),
});

/** Khung giờ cần thuê HLV (cùng dạng khung giờ của đơn) */
export type CoachSlot = { date: string; startMinute: number; endMinute: number };

export type CoachPlan = {
  coachId: bigint;
  name: string;
  hourlyRate: number;
  items: { minutes: number; subtotal: number; startsAt: Date; endsAt: Date }[];
  total: number;
};

/** Đơn còn giữ giờ của HLV: đang chờ, đã xác nhận hoặc đã hoàn thành (như trạng thái giữ chỗ của 365sport) */
const HOLDING = ["pending", "confirmed", "completed"];

const toDto = (row: Row) => ({
  id: Number(row.id),
  courtId: Number(row.court_id),
  name: row.name,
  slug: row.slug,
  phone: row.phone,
  email: row.email,
  photo: row.photo,
  specialties: row.specialties,
  certifications: row.certifications,
  bio: row.bio,
  yearsExperience: row.years_experience,
  hourlyRate: Number(row.hourly_rate),
  isActive: row.is_active,
});

/** Giá theo giờ × số phút, làm tròn lên đồng */
const priceOf = (rate: number, minutes: number) => Math.ceil((rate * minutes) / 60);

@Injectable()
export class CourtCoachService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Báo giá thuê HLV cho các khung giờ: HLV phải thuộc đúng chi nhánh và đang hoạt động; mỗi khung tính theo số phút
   * (như `CoachBookingService::quote` của 365sport). Chưa kiểm tra trùng giờ, việc đó làm lúc giữ chỗ.
   */
  async quote(courtId: number, coachId: number, slots: CoachSlot[]): Promise<CoachPlan> {
    const coach = await this.prisma.court_coaches.findFirst({
      where: { id: BigInt(coachId), court_id: BigInt(courtId), is_active: true },
    });
    if (!coach) {
      throw apiError(404, "coach_not_found", "Huấn luyện viên không có ở chi nhánh này.");
    }
    const rate = Number(coach.hourly_rate);
    const items = slots.map((slot) => {
      const minutes = slot.endMinute - slot.startMinute;
      return {
        minutes,
        subtotal: priceOf(rate, minutes),
        startsAt: slotInstant(slot.date, slot.startMinute),
        endsAt: slotInstant(slot.date, slot.endMinute),
      };
    });
    return {
      coachId: coach.id,
      name: coach.name,
      hourlyRate: rate,
      items,
      total: items.reduce((sum, item) => sum + item.subtotal, 0),
    };
  }

  /** Khoá HLV rồi kiểm tra không trùng giờ với đơn khác đang giữ chỗ; gọi trong transaction tạo đơn */
  async assertFree(tx: Db, plan: CoachPlan) {
    await tx.$queryRaw`select id from court_coaches where id = ${plan.coachId} for update`;
    for (const item of plan.items) {
      const clash = await tx.$queryRaw<{ id: bigint }[]>`
        select bc.id from court_booking_coaches bc
        join court_bookings b on b.id = bc.booking_id
        where bc.coach_id = ${plan.coachId}
          and bc.starts_at < ${item.endsAt} and bc.ends_at > ${item.startsAt}
          and b.status in ('pending', 'confirmed', 'completed')
        limit 1`;
      if (clash.length > 0) {
        throw apiError(409, "coach_busy", `Huấn luyện viên ${plan.name} đã có lịch trong giờ này.`);
      }
    }
  }

  /** Ghi HLV vào đơn: một dòng thuê cho mỗi khung giờ (tiền HLV nằm trong tổng đơn qua dòng phát sinh `extraOf`) */
  async attach(tx: Db, bookingId: bigint, plan: CoachPlan) {
    const now = new Date();
    await tx.court_booking_coaches.createMany({
      data: plan.items.map((item) => ({
        booking_id: bookingId,
        coach_id: plan.coachId,
        coach_name: plan.name,
        hourly_rate: plan.hourlyRate,
        minutes: item.minutes,
        subtotal: item.subtotal,
        starts_at: item.startsAt,
        ends_at: item.endsAt,
        created_at: now,
      })),
    });
  }

  /** Dòng phát sinh `coach` của đơn: tiền thuê HLV (dùng ở luồng tạo đơn của admin) */
  extraOf(plan: CoachPlan) {
    const minutes = plan.items.reduce((sum, item) => sum + item.minutes, 0);
    return {
      kind: "coach",
      service_id: null,
      label: `Thuê HLV ${plan.name} (${minutes} phút)`,
      quantity: 1,
      unit_price: plan.total,
      amount: plan.total,
    };
  }

  /** Mã HLV đang bận trong các khung giờ (để loại khỏi danh sách chọn) */
  async busyCoachIds(courtId: number, slots: CoachSlot[]) {
    if (slots.length === 0) return new Set<bigint>();
    const rows = await this.prisma.court_booking_coaches.findMany({
      where: {
        OR: slots.map((slot) => ({
          starts_at: { lt: slotInstant(slot.date, slot.endMinute) },
          ends_at: { gt: slotInstant(slot.date, slot.startMinute) },
        })),
      },
      select: { coach_id: true, booking_id: true },
    });
    if (rows.length === 0) return new Set<bigint>();
    const holding = await this.prisma.court_bookings.findMany({
      where: {
        id: { in: rows.map((row) => row.booking_id) },
        status: { in: HOLDING },
        court_id: BigInt(courtId),
      },
      select: { id: true },
    });
    const live = new Set(holding.map((row) => row.id));
    return new Set(rows.filter((row) => live.has(row.booking_id)).map((row) => row.coach_id));
  }

  /** Danh sách HLV đang hoạt động của chi nhánh (công khai); có khung giờ thì bỏ HLV đang bận */
  async publicList(courtId: number, slots: CoachSlot[]) {
    const rows = await this.prisma.court_coaches.findMany({
      where: { court_id: BigInt(courtId), is_active: true },
      orderBy: [{ name: "asc" }],
    });
    const busy = await this.busyCoachIds(courtId, slots);
    return { items: rows.filter((row) => !busy.has(row.id)).map(toDto) };
  }

  async publicGet(id: number) {
    const row = await this.prisma.court_coaches.findFirst({
      where: { id: BigInt(id), is_active: true },
    });
    if (!row) throw apiError(404, "coach_not_found", "Không tìm thấy huấn luyện viên.");
    return toDto(row);
  }

  async list(query: z.infer<typeof coachListQuery>) {
    const rows = await this.prisma.court_coaches.findMany({
      where: {
        ...(query.courtId ? { court_id: BigInt(query.courtId) } : {}),
        ...(query.active ? { is_active: query.active === "1" } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { phone: { contains: query.search } },
              ],
            }
          : {}),
      },
      orderBy: [{ is_active: "desc" }, { name: "asc" }],
      take: 500,
    });
    const courts = await this.prisma.courts.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.court_id))] } },
      select: { id: true, name: true },
    });
    const names = new Map(courts.map((court) => [court.id, court.name]));
    const counts = await this.prisma.court_booking_coaches.groupBy({
      by: ["coach_id"],
      where: { coach_id: { in: rows.map((row) => row.id) } },
      _count: { _all: true },
    });
    const used = new Map(counts.map((count) => [count.coach_id, count._count._all]));
    return {
      items: rows.map((row) => ({
        ...toDto(row),
        courtName: names.get(row.court_id) ?? null,
        bookingCount: used.get(row.id) ?? 0,
      })),
    };
  }

  async get(id: number) {
    const row = await this.prisma.court_coaches.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "coach_not_found", "Không tìm thấy huấn luyện viên.");
    return toDto(row);
  }

  /** Thêm (id = null) hoặc sửa HLV; chủ chi nhánh được lấy từ chi nhánh như 365sport */
  async save(id: number | null, body: CoachBody) {
    const court = await this.prisma.courts.findUnique({
      where: { id: BigInt(body.courtId) },
      select: { partner_id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy chi nhánh.");
    const data = {
      court_id: BigInt(body.courtId),
      partner_id: court.partner_id,
      name: body.name,
      phone: body.phone || null,
      email: body.email || null,
      photo: body.photo || null,
      specialties: body.specialties || null,
      certifications: body.certifications || null,
      bio: body.bio || null,
      years_experience: body.yearsExperience,
      hourly_rate: body.hourlyRate,
      is_active: body.isActive,
      updated_at: new Date(),
    };
    if (id !== null) {
      const exists = await this.prisma.court_coaches.findUnique({
        where: { id: BigInt(id) },
        select: { id: true },
      });
      if (!exists) throw apiError(404, "coach_not_found", "Không tìm thấy huấn luyện viên.");
      return toDto(await this.prisma.court_coaches.update({ where: { id: BigInt(id) }, data }));
    }
    const base = slugify(body.name) || "hlv";
    let slug = base;
    for (let i = 2; await this.prisma.court_coaches.findUnique({ where: { slug } }); i += 1) {
      slug = `${base}-${i}`;
    }
    return toDto(await this.prisma.court_coaches.create({ data: { ...data, slug } }));
  }

  /** Đã có đơn thì không xoá, chỉ ngừng hoạt động (như 365sport) */
  async remove(id: number) {
    const used = await this.prisma.court_booking_coaches.count({ where: { coach_id: BigInt(id) } });
    if (used > 0) {
      throw apiError(
        409,
        "coach_in_use",
        "Huấn luyện viên đã có đơn đặt, không xoá được. Hãy chuyển sang ngừng hoạt động.",
      );
    }
    const found = await this.prisma.court_coaches.deleteMany({ where: { id: BigInt(id) } });
    if (found.count === 0)
      throw apiError(404, "coach_not_found", "Không tìm thấy huấn luyện viên.");
    return { ok: true as const };
  }
}
