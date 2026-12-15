import { NotificationsService } from "../notifications/notifications.service.js";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { SKILL_LEVELS, type SkillLevel } from "../customers/skill-levels.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../common/values.js";
import { dateValue, slotInstant } from "./bookings.service.js";

const skill = z.enum(SKILL_LEVELS);
const rank = (level: string | null) => (level ? SKILL_LEVELS.indexOf(level as SkillLevel) + 1 : 0);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const openMatchBody = z.object({
  bookingId: zId,
  playersNeeded: z.number().int().min(1, "Cần thêm ít nhất 1 người.").max(50, "Tối đa 50 người."),
  minSkillLevel: skill.nullish().transform((value) => value ?? null),
  maxSkillLevel: skill.nullish().transform((value) => value ?? null),
  pricePerPlayer: z.number().int().min(0).max(1e10).nullish(),
  note: optionalText(1000),
  bankBin: optionalText(10),
  bankAccountNumber: optionalText(50),
  bankAccountHolder: optionalText(150),
});

export const openMatchListQuery = zPage.extend({
  courtId: zId.optional(),
  unitId: zId.optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  skillLevel: skill.optional(),
});

export const openMatchAdminQuery = zPage.extend({
  status: z.enum(["open", "full", "cancelled", "expired"]).optional(),
  courtId: zId.optional(),
});

const dateText = (value: Date) => value.toISOString().slice(0, 10);

type MatchRow = {
  id: bigint;
  booking_id: bigint;
  host_customer_id: string;
  court_id: bigint;
  unit_id: bigint | null;
  play_date: Date;
  start_minute: number;
  end_minute: number;
  players_needed: number;
  players_joined: number;
  min_skill_level: string | null;
  max_skill_level: string | null;
  price_per_player: bigint | null;
  note: string | null;
  status: string;
  created_at: Date;
};

/**
 * "Tìm bạn chơi" (như `OpenMatchController` của 365sport): khách đã có đơn đặt sân đã thanh toán mở đơn của mình cho khách
 * khác xin ghép cùng chơi. Mỗi đơn một kèo, khách khác vào ngay (không cần chủ kèo duyệt), đủ người thì kèo "full", có người
 * rời thì mở lại. Tính năng tắt mặc định, bật bằng `FEATURE_OPEN_MATCH`.
 */
@Injectable()
export class CourtOpenMatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly notify: NotificationsService,
  ) {}

  isEnabled() {
    return this.config.get("FEATURE_OPEN_MATCH", { infer: true }) === true;
  }

  /** Tính năng tắt thì mọi API trả 404 như route bị gỡ (`FeatureRoutes` của 365sport) */
  private assertEnabled() {
    if (!this.isEnabled()) throw apiError(404, "feature_disabled", "Tính năng chưa được bật.");
  }

  private async names(rows: MatchRow[]) {
    const [courts, units, customers] = await Promise.all([
      this.prisma.courts.findMany({
        where: { id: { in: [...new Set(rows.map((row) => row.court_id))] } },
        select: { id: true, name: true, slug: true },
      }),
      this.prisma.court_units.findMany({
        where: { id: { in: rows.flatMap((row) => (row.unit_id ? [row.unit_id] : [])) } },
        select: { id: true, name: true },
      }),
      this.prisma.customers.findMany({
        where: { id: { in: [...new Set(rows.map((row) => row.host_customer_id))] } },
        select: { id: true, full_name: true, phone: true, skill_level: true },
      }),
    ]);
    return {
      court: new Map(courts.map((row) => [row.id, row])),
      unit: new Map(units.map((row) => [row.id, row])),
      host: new Map(customers.map((row) => [row.id, row])),
    };
  }

  private async summaries(rows: MatchRow[]) {
    const names = await this.names(rows);
    return rows.map((row) => {
      const court = names.court.get(row.court_id);
      const host = names.host.get(row.host_customer_id);
      return {
        id: Number(row.id),
        hostName: host?.full_name ?? null,
        hostPhone: host?.phone ?? null,
        courtId: Number(row.court_id),
        courtName: court?.name ?? null,
        courtSlug: court?.slug ?? null,
        unitId: row.unit_id === null ? null : Number(row.unit_id),
        unitName: row.unit_id === null ? null : (names.unit.get(row.unit_id)?.name ?? null),
        playDate: dateText(row.play_date),
        startMinute: row.start_minute,
        endMinute: row.end_minute,
        playersNeeded: row.players_needed,
        playersJoined: row.players_joined,
        minSkillLevel: row.min_skill_level,
        maxSkillLevel: row.max_skill_level,
        pricePerPlayer: row.price_per_player === null ? null : Number(row.price_per_player),
        note: row.note,
        status: row.status,
        createdAt: row.created_at.toISOString(),
      };
    });
  }

  private async detail(row: MatchRow) {
    const [summary] = await this.summaries([row]);
    const participants = await this.prisma.court_open_match_participants.findMany({
      where: { open_match_id: row.id, status: "joined" },
      orderBy: { id: "asc" },
    });
    const customers = await this.prisma.customers.findMany({
      where: { id: { in: participants.map((item) => item.customer_id) } },
      select: { id: true, full_name: true, skill_level: true },
    });
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    const hostLevel = await this.prisma.customers.findUnique({
      where: { id: row.host_customer_id },
      select: { skill_level: true },
    });
    return {
      ...summary!,
      hostId: row.host_customer_id,
      hostSkillLevel: hostLevel?.skill_level ?? null,
      participants: participants.map((item) => ({
        customerId: item.customer_id,
        fullName: byId.get(item.customer_id)?.full_name ?? null,
        skillLevel: byId.get(item.customer_id)?.skill_level ?? null,
        joinedAt: item.created_at.toISOString(),
      })),
    };
  }

  private async row(id: number): Promise<MatchRow> {
    const row = await this.prisma.court_open_matches.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "not_found", "Không tìm thấy kèo.");
    return row;
  }

  /** Kèo đang mở để duyệt: bỏ kèo của chính khách và kèo khách đã tham gia */
  async list(userId: string, query: z.infer<typeof openMatchListQuery>) {
    this.assertEnabled();
    const joined = await this.prisma.court_open_match_participants.findMany({
      where: { customer_id: userId, status: "joined" },
      select: { open_match_id: true },
    });
    const levels = query.skillLevel
      ? SKILL_LEVELS.filter((level) => rank(level) <= rank(query.skillLevel!))
      : null;
    const upper = query.skillLevel
      ? SKILL_LEVELS.filter((level) => rank(level) >= rank(query.skillLevel!))
      : null;
    const where = {
      status: "open",
      host_customer_id: { not: userId },
      id: { notIn: joined.map((row) => row.open_match_id) },
      ...(query.courtId ? { court_id: BigInt(query.courtId) } : {}),
      ...(query.unitId ? { unit_id: BigInt(query.unitId) } : {}),
      ...(query.date ? { play_date: dateValue(query.date) } : {}),
      ...(levels && upper
        ? {
            AND: [
              { OR: [{ min_skill_level: null }, { min_skill_level: { in: [...levels] } }] },
              { OR: [{ max_skill_level: null }, { max_skill_level: { in: [...upper] } }] },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.court_open_matches.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_open_matches.count({ where }),
    ]);
    return { items: await this.summaries(rows), total, page: query.page, limit: query.limit };
  }

  async get(id: number) {
    this.assertEnabled();
    return this.detail(await this.row(id));
  }

  /** Chủ đơn mở kèo từ đơn đã thanh toán, lịch chơi chưa diễn ra và chưa từng mở kèo */
  async create(userId: string, body: z.infer<typeof openMatchBody>) {
    this.assertEnabled();
    const booking = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(body.bookingId) },
      include: {
        court_booking_slots: {
          where: { status: "active" },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
        },
      },
    });
    if (!booking) throw apiError(404, "not_found", "Không tìm thấy đơn đặt sân.");
    if (booking.customer_id !== userId) {
      throw apiError(403, "not_owner", "Đơn đặt sân này không thuộc về bạn.");
    }
    if (booking.status !== "confirmed") {
      throw apiError(
        422,
        "booking_not_paid",
        "Chỉ đơn đã thanh toán hoặc đã đặt cọc mới mở kèo được.",
      );
    }
    const first = booking.court_booking_slots[0];
    const last = booking.court_booking_slots[booking.court_booking_slots.length - 1];
    if (
      !first ||
      !last ||
      slotInstant(dateText(first.slot_date), first.start_minute) <= new Date()
    ) {
      throw apiError(422, "no_upcoming", "Đơn này không còn lịch chơi sắp tới để mở kèo.");
    }
    if (await this.prisma.court_open_matches.count({ where: { booking_id: booking.id } })) {
      throw apiError(409, "already_open", "Đơn này đã mở kèo rồi.");
    }
    const row = await this.prisma.court_open_matches.create({
      data: {
        booking_id: booking.id,
        host_customer_id: userId,
        court_id: booking.court_id,
        unit_id: first.unit_id,
        play_date: first.slot_date,
        start_minute: first.start_minute,
        end_minute: last.end_minute,
        players_needed: body.playersNeeded,
        min_skill_level: body.minSkillLevel,
        max_skill_level: body.maxSkillLevel,
        price_per_player: body.pricePerPlayer ?? null,
        note: body.note,
        bank_bin: body.bankBin,
        bank_account_number: body.bankAccountNumber,
        bank_account_holder: body.bankAccountHolder,
      },
    });
    return this.detail(row);
  }

  /** Khách khác vào kèo ngay, khoá dòng kèo để hai người không cùng chiếm suất cuối */
  async join(userId: string, id: number) {
    this.assertEnabled();
    const match = await this.row(id);
    if (match.host_customer_id === userId) {
      throw apiError(422, "is_host", "Bạn không thể tham gia kèo của chính mình.");
    }
    if (match.status !== "open") {
      throw apiError(422, "not_open", "Kèo này không còn nhận thêm người.");
    }
    const already = await this.prisma.court_open_match_participants.count({
      where: { open_match_id: match.id, customer_id: userId, status: "joined" },
    });
    if (already) throw apiError(409, "already_joined", "Bạn đã tham gia kèo này rồi.");

    const ok = await this.prisma.$transaction(async (db) => {
      const locked = await db.$queryRaw<{ status: string; joined: number; needed: number }[]>`
        select status, players_joined as joined, players_needed as needed
        from court_open_matches where id = ${match.id} for update`;
      const current = locked[0];
      if (!current || current.status !== "open" || current.joined >= current.needed) return false;
      await db.court_open_match_participants.upsert({
        where: { open_match_id_customer_id: { open_match_id: match.id, customer_id: userId } },
        create: { open_match_id: match.id, customer_id: userId, status: "joined" },
        update: { status: "joined", updated_at: new Date() },
      });
      const joined = current.joined + 1;
      await db.court_open_matches.update({
        where: { id: match.id },
        data: {
          players_joined: joined,
          status: joined >= current.needed ? "full" : "open",
          updated_at: new Date(),
        },
      });
      return true;
    });
    if (!ok) {
      throw apiError(409, "just_full", "Kèo này vừa đủ người. Vui lòng chọn kèo khác.");
    }
    await this.notify.openMatchEvent(id, "joined", userId);
    return this.detail(await this.row(id));
  }

  /** Người đã tham gia rời kèo, trả lại một suất và mở lại kèo đang đầy */
  async leave(userId: string, id: number) {
    this.assertEnabled();
    const match = await this.row(id);
    const participant = await this.prisma.court_open_match_participants.findFirst({
      where: { open_match_id: match.id, customer_id: userId, status: "joined" },
    });
    if (!participant) throw apiError(422, "not_joined", "Bạn chưa tham gia kèo này.");
    await this.prisma.$transaction(async (db) => {
      await db.court_open_match_participants.update({
        where: { id: participant.id },
        data: { status: "left", updated_at: new Date() },
      });
      const locked = await db.$queryRaw<{ status: string; joined: number }[]>`
        select status, players_joined as joined from court_open_matches
        where id = ${match.id} for update`;
      const current = locked[0];
      if (!current) return;
      await db.court_open_matches.update({
        where: { id: match.id },
        data: {
          players_joined: Math.max(0, current.joined - 1),
          ...(current.status === "full" ? { status: "open" } : {}),
          updated_at: new Date(),
        },
      });
    });
    await this.notify.openMatchEvent(match.id, "left", userId);
    return { ok: true };
  }

  /** Chủ kèo huỷ cả kèo */
  async cancelByHost(userId: string, id: number) {
    this.assertEnabled();
    const match = await this.row(id);
    if (match.host_customer_id !== userId) {
      throw apiError(403, "not_host", "Chỉ chủ kèo mới huỷ được kèo này.");
    }
    if (match.status === "cancelled") {
      throw apiError(409, "already_cancelled", "Kèo này đã huỷ rồi.");
    }
    await this.prisma.court_open_matches.update({
      where: { id: match.id },
      data: { status: "cancelled", updated_at: new Date() },
    });
    await this.notify.openMatchEvent(match.id, "cancelled", userId);
    return { ok: true };
  }

  /* ---------- Quản trị: xem và can thiệp ---------- */

  async adminList(query: z.infer<typeof openMatchAdminQuery>) {
    this.assertEnabled();
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.courtId ? { court_id: BigInt(query.courtId) } : {}),
    };
    const [rows, total, counts] = await Promise.all([
      this.prisma.court_open_matches.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_open_matches.count({ where }),
      this.prisma.court_open_matches.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    return {
      items: await this.summaries(rows),
      total,
      page: query.page,
      limit: query.limit,
      counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
    };
  }

  async adminGet(id: number) {
    this.assertEnabled();
    return this.detail(await this.row(id));
  }

  /** Admin huỷ kèo đang mở hoặc đã đủ người (nút "Huỷ kèo" của màn quản trị 365sport) */
  async adminCancel(id: number) {
    this.assertEnabled();
    const match = await this.row(id);
    if (match.status !== "open" && match.status !== "full") {
      throw apiError(422, "not_cancellable", "Chỉ huỷ được kèo đang mở hoặc đã đủ người.");
    }
    await this.prisma.court_open_matches.update({
      where: { id: match.id },
      data: { status: "cancelled", updated_at: new Date() },
    });
    return { ok: true };
  }
}
