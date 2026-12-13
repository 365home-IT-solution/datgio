import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";
import { GENERAL_SPORT, SKILL_LEVELS, skillLabel, skillOptions } from "./skill-levels.js";

const level = z.enum(SKILL_LEVELS);
const note = z
  .string()
  .trim()
  .max(500, "Ghi chú tối đa 500 ký tự.")
  .nullish()
  .transform((value) => value || null);

export const selfSkillBody = z.object({ level, note });
export const adminSkillBody = z.object({ level, note });
export const adminSkillCreateBody = z.object({
  customerId: z.string().uuid(),
  sportType: z.string().trim().min(1).max(100).default(GENERAL_SPORT),
  level,
  note,
});
export const skillAdminQuery = zPage.extend({
  search: z.string().trim().max(100).optional(),
  customerId: z.string().uuid().optional(),
  sportType: z.string().trim().max(100).optional(),
  level: level.optional(),
  source: z.enum(["self", "staff"]).optional(),
  requested: z.enum(["0", "1"]).optional(),
});

type Row = Prisma.player_skill_levelsGetPayload<object>;
type Db = Prisma.TransactionClient;

const iso = (value: Date | null) => value?.toISOString() ?? null;

const present = (row: Row) => ({
  id: Number(row.id),
  sportType: row.sport_type,
  level: row.level,
  levelLabel: skillLabel(row.level),
  source: row.source,
  verified: row.source === "staff",
  note: row.note,
  assessedAt: iso(row.assessed_at),
  assessmentRequestedAt: iso(row.assessment_requested_at),
  updatedAt: row.updated_at.toISOString(),
});

/**
 * Trình độ người chơi (như `PlayerSkillService` của 365sport): nơi duy nhất ghi bảng `player_skill_levels` và lịch sử, rồi đồng
 * bộ sang `customers.skill_level` (trình độ chung, dùng cho kèo "Tìm bạn chơi") và `customers.sport_levels`. Khách tự khai theo
 * từng môn; nhân viên đánh giá thì trình độ thành "đã xác nhận" và khách không tự đổi được nữa, chỉ xin đánh giá lại.
 */
@Injectable()
export class PlayerSkillService {
  constructor(private readonly prisma: PrismaService) {}

  /** Môn hợp lệ cho khách chọn: trình độ chung và các môn đang hiển thị */
  async sports() {
    const rows = await this.prisma.sport_categories.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      select: { slug: true, name: true },
    });
    return [
      { sportType: GENERAL_SPORT, name: "Trình độ chung" },
      ...rows.map((row) => ({ sportType: row.slug, name: row.name })),
    ];
  }

  /** Ghi lại hai cột trên `customers` theo bảng `player_skill_levels` */
  private async syncCustomer(db: Db, customerId: string) {
    const rows = await db.player_skill_levels.findMany({ where: { customer_id: customerId } });
    const general = rows.find((row) => row.sport_type === GENERAL_SPORT)?.level ?? null;
    const sports = Object.fromEntries(
      rows
        .filter((row) => row.sport_type !== GENERAL_SPORT)
        .map((row) => [row.sport_type, row.level]),
    );
    await db.customers.update({
      where: { id: customerId },
      data: {
        skill_level: general,
        sport_levels: Object.keys(sports).length > 0 ? sports : Prisma.DbNull,
      },
    });
  }

  /**
   * Đặt hoặc xoá (`newLevel` null) trình độ một môn. Khách tự khai mà trình độ đã được nhân viên xác nhận thì bị chặn
   * (422 `skill_level_locked`); tự khai lại đúng trình độ đã xác nhận thì giữ nguyên.
   */
  private async set(
    customerId: string,
    sport: string,
    newLevel: string | null,
    source: "self" | "staff",
    byUserId: string | null,
    noteText: string | null,
  ) {
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`select id from player_skill_levels
        where customer_id = ${customerId}::uuid and sport_type = ${sport} for update`;
      const row = await db.player_skill_levels.findUnique({
        where: { customer_id_sport_type: { customer_id: customerId, sport_type: sport } },
      });
      if (source === "self" && row?.source === "staff" && row.level !== newLevel) {
        throw apiError(
          422,
          "skill_level_locked",
          "Trình độ này đã được nhân viên sân xác nhận. Hãy xin đánh giá lại thay vì tự đổi.",
        );
      }
      const log = (from: string | null, to: string | null) =>
        db.player_skill_level_logs.create({
          data: {
            customer_id: customerId,
            sport_type: sport,
            from_level: from,
            to_level: to,
            source,
            changed_by: byUserId,
            note: noteText,
          },
        });

      if (newLevel === null) {
        if (row) {
          await db.player_skill_levels.delete({ where: { id: row.id } });
          await log(row.level, null);
        }
        await this.syncCustomer(db, customerId);
        return null;
      }
      if (source === "self" && row?.source === "staff" && row.level === newLevel) return row;

      const now = new Date();
      if (row && row.level === newLevel && row.source === source) {
        // Không đổi trình độ: chỉ cập nhật ghi chú, và nếu nhân viên xác nhận lại thì ghi dấu đánh giá
        return db.player_skill_levels.update({
          where: { id: row.id },
          data: {
            note: noteText ?? row.note,
            updated_at: now,
            ...(source === "staff"
              ? { assessed_by: byUserId, assessed_at: now, assessment_requested_at: null }
              : {}),
          },
        });
      }
      const data = {
        level: newLevel,
        source,
        note: noteText,
        assessed_by: source === "staff" ? byUserId : null,
        assessed_at: source === "staff" ? now : null,
        updated_at: now,
        ...(source === "staff" ? { assessment_requested_at: null } : {}),
      };
      const saved = row
        ? await db.player_skill_levels.update({ where: { id: row.id }, data })
        : await db.player_skill_levels.create({
            data: { customer_id: customerId, sport_type: sport, ...data },
          });
      await log(row?.level ?? null, newLevel);
      await this.syncCustomer(db, customerId);
      return saved;
    });
  }

  /* ---------- Khách ---------- */

  async mine(customerId: string) {
    const [rows, sports] = await Promise.all([
      this.prisma.player_skill_levels.findMany({
        where: { customer_id: customerId },
        orderBy: { sport_type: "asc" },
      }),
      this.sports(),
    ]);
    rows.sort(
      (a, b) => Number(b.sport_type === GENERAL_SPORT) - Number(a.sport_type === GENERAL_SPORT),
    );
    return { skills: rows.map(present), levels: skillOptions(), sports };
  }

  private async assertSport(sport: string) {
    if (!(await this.sports()).some((item) => item.sportType === sport)) {
      throw apiError(404, "unknown_sport", "Môn thể thao không tồn tại.");
    }
  }

  async declare(customerId: string, sport: string, body: z.infer<typeof selfSkillBody>) {
    await this.assertSport(sport);
    const row = await this.set(customerId, sport, body.level, "self", null, body.note);
    return present(row!);
  }

  async remove(customerId: string, sport: string) {
    const row = await this.prisma.player_skill_levels.findUnique({
      where: { customer_id_sport_type: { customer_id: customerId, sport_type: sport } },
    });
    if (!row) throw apiError(404, "not_found", "Chưa có trình độ cho môn này.");
    if (row.source === "staff") {
      throw apiError(
        422,
        "skill_level_locked",
        "Trình độ này đã được nhân viên sân xác nhận nên không xoá được.",
      );
    }
    await this.set(customerId, sport, null, "self", null, null);
    return { ok: true };
  }

  /** Khách xin nhân viên đánh giá hoặc xác nhận lại (phải đã tự khai trình độ môn đó) */
  async requestAssessment(customerId: string, sport: string) {
    const row = await this.prisma.player_skill_levels.findUnique({
      where: { customer_id_sport_type: { customer_id: customerId, sport_type: sport } },
    });
    if (!row) {
      throw apiError(404, "not_found", "Hãy khai trình độ của môn này trước khi xin đánh giá.");
    }
    const saved = await this.prisma.player_skill_levels.update({
      where: { id: row.id },
      data: { assessment_requested_at: new Date(), updated_at: new Date() },
    });
    return present(saved);
  }

  async history(customerId: string) {
    const rows = await this.prisma.player_skill_level_logs.findMany({
      where: { customer_id: customerId },
      orderBy: { id: "desc" },
      take: 100,
    });
    return {
      items: rows.map((row) => ({
        sportType: row.sport_type,
        fromLevel: row.from_level,
        toLevel: row.to_level,
        toLevelLabel: skillLabel(row.to_level),
        source: row.source,
        note: row.note,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }

  /* ---------- Quản trị (nhân viên sân) ---------- */

  private async adminItems(rows: Row[]) {
    const customers = await this.prisma.customers.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.customer_id))] } },
      select: { id: true, full_name: true, phone: true },
    });
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    return rows.map((row) => {
      const customer = byId.get(row.customer_id);
      return {
        ...present(row),
        assessedBy: row.assessed_by,
        customer: customer
          ? { id: customer.id, fullName: customer.full_name, phone: customer.phone }
          : null,
      };
    });
  }

  async adminList(query: z.infer<typeof skillAdminQuery>) {
    const matching = query.search
      ? await this.prisma.customers.findMany({
          where: {
            deleted_at: null,
            OR: [
              { full_name: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
            ],
          },
          select: { id: true },
          take: 500,
        })
      : null;
    const where: Prisma.player_skill_levelsWhereInput = {
      ...(query.customerId ? { customer_id: query.customerId } : {}),
      ...(query.sportType ? { sport_type: query.sportType } : {}),
      ...(query.level ? { level: query.level } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.requested === "1" ? { assessment_requested_at: { not: null } } : {}),
      ...(matching ? { customer_id: { in: matching.map((customer) => customer.id) } } : {}),
    };
    const [rows, total, requested, sports] = await Promise.all([
      this.prisma.player_skill_levels.findMany({
        where,
        orderBy: [
          { assessment_requested_at: { sort: "desc", nulls: "last" } },
          { updated_at: "desc" },
        ],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.player_skill_levels.count({ where }),
      this.prisma.player_skill_levels.count({ where: { assessment_requested_at: { not: null } } }),
      this.sports(),
    ]);
    return {
      items: await this.adminItems(rows),
      total,
      page: query.page,
      limit: query.limit,
      requestedCount: requested,
      levels: skillOptions(),
      sports,
    };
  }

  private async rowOrFail(id: number) {
    const row = await this.prisma.player_skill_levels.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "not_found", "Không tìm thấy trình độ.");
    return row;
  }

  async adminGet(id: number) {
    const [item] = await this.adminItems([await this.rowOrFail(id)]);
    return item!;
  }

  /** Nhân viên đánh giá hoặc xác nhận trình độ: trình độ thành "đã xác nhận" và xoá yêu cầu đánh giá lại */
  async adminAssess(
    staffId: string,
    customerId: string,
    sport: string,
    newLevel: string,
    noteText: string | null,
  ) {
    const customer = await this.prisma.customers.findFirst({
      where: { id: customerId, deleted_at: null },
      select: { id: true },
    });
    if (!customer) throw apiError(404, "customer_not_found", "Không tìm thấy khách hàng.");
    const row = await this.set(customerId, sport, newLevel, "staff", staffId, noteText);
    const [item] = await this.adminItems([row!]);
    return item!;
  }

  async adminCreate(staffId: string, body: z.infer<typeof adminSkillCreateBody>) {
    return this.adminAssess(staffId, body.customerId, body.sportType, body.level, body.note);
  }

  async adminUpdate(staffId: string, id: number, body: z.infer<typeof adminSkillBody>) {
    const row = await this.rowOrFail(id);
    return this.adminAssess(
      staffId,
      row.customer_id,
      row.sport_type,
      body.level,
      body.note ?? row.note,
    );
  }

  async adminRemove(staffId: string, id: number) {
    const row = await this.rowOrFail(id);
    await this.set(row.customer_id, row.sport_type, null, "staff", staffId, "Nhân viên xoá");
    return { ok: true };
  }

  async adminHistory(id: number) {
    const row = await this.rowOrFail(id);
    const logs = await this.prisma.player_skill_level_logs.findMany({
      where: { customer_id: row.customer_id, sport_type: row.sport_type },
      orderBy: { id: "desc" },
      take: 100,
    });
    return {
      items: logs.map((log) => ({
        fromLevel: log.from_level,
        toLevel: log.to_level,
        toLevelLabel: skillLabel(log.to_level),
        source: log.source,
        changedBy: log.changed_by,
        note: log.note,
        createdAt: log.created_at.toISOString(),
      })),
    };
  }
}
