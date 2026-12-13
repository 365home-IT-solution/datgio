import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

type TournamentRow = Prisma.tournamentsGetPayload<object>;
type MatchRow = Prisma.tournament_matchesGetPayload<object>;

const STATUSES = ["draft", "open", "ongoing", "finished", "cancelled"] as const;
const PUBLIC_STATUSES = ["open", "ongoing", "finished"];
const VN_OFFSET_MS = 7 * 3_600_000;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ.");
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

/** Thêm hoặc sửa giải (như `TournamentAdminController` của 365sport): hạn đăng ký không sau ngày bắt đầu */
export const tournamentBody = z
  .object({
    partnerId: z.string().uuid().nullish(),
    title: z.string().trim().min(2, "Nhập tên giải.").max(150),
    description: text(10_000),
    location: text(255),
    banner: text(500),
    startDate: day,
    endDate: day,
    registrationDeadline: day,
    maxTeams: z.number().int().min(2).max(256).default(16),
    entryFee: z.number().int().min(0).max(100_000_000).default(0),
    prizeInfo: text(500),
    status: z.enum(STATUSES).default("draft"),
  })
  .refine((value) => value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "Ngày kết thúc không được trước ngày bắt đầu.",
  })
  .refine((value) => value.registrationDeadline <= value.startDate, {
    path: ["registrationDeadline"],
    message: "Hạn đăng ký không được sau ngày bắt đầu.",
  });
export type TournamentBody = z.infer<typeof tournamentBody>;

export const tournamentPublicQuery = zPage.extend({
  status: z.enum(["open", "ongoing", "finished"]).optional(),
});
export const tournamentAdminQuery = zPage.extend({
  status: z.enum(STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});
export const registerBody = z.object({ teamCode: z.string().trim().length(8) });
export const decideRegistrationBody = z.object({
  decision: z.enum(["approved", "rejected"]),
  feePaid: z.boolean().optional(),
  note: z.string().trim().max(255).nullish(),
});
export const registrationQuery = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});
export const matchBody = z.object({
  teamAId: z.number().int().positive(),
  teamBId: z.number().int().positive(),
  round: text(50),
  scheduledAt: z.string().datetime({ offset: true }).nullish(),
  venue: text(255),
  scoreA: z.number().int().min(0).max(999).nullish(),
  scoreB: z.number().int().min(0).max(999).nullish(),
});
export type MatchBody = z.infer<typeof matchBody>;

const dayOf = (value: Date) => value.toISOString().slice(0, 10);
const dateValue = (value: string) => new Date(`${value}T00:00:00Z`);
const iso = (value: Date | null) => value?.toISOString() ?? null;

/**
 * Giải đấu (như `TournamentService` của 365Home sport): các đội đăng ký bằng mã đội (trưởng nhóm), admin duyệt và ghi nhận
 * đã thu lệ phí, xếp trận, nhập tỉ số và bảng xếp hạng (thắng 3 điểm, hoà 1, thua 0).
 */
@Injectable()
export class TournamentsService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------- Chung ---------- */

  /** Hết hạn đăng ký sau hết ngày hạn theo giờ Việt Nam */
  private deadlinePassed(row: TournamentRow) {
    return (
      dateValue(dayOf(row.registration_deadline)).getTime() + 86_400_000 - VN_OFFSET_MS <=
      Date.now()
    );
  }

  /** Còn đăng ký được: giải đang mở, chưa quá hạn và còn chỗ (tính cả đội chờ duyệt để không nhận quá số đội) */
  private async acceptsRegistration(
    row: TournamentRow,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    if (row.status !== "open" || this.deadlinePassed(row)) return false;
    const taken = await db.tournament_teams.count({
      where: { tournament_id: row.id, status: { in: ["pending", "approved"] } },
    });
    return taken < row.max_teams;
  }

  private async summary(row: TournamentRow) {
    const approved = await this.prisma.tournament_teams.count({
      where: { tournament_id: row.id, status: "approved" },
    });
    return {
      id: Number(row.id),
      partnerId: row.partner_id,
      title: row.title,
      location: row.location,
      banner: row.banner,
      startDate: dayOf(row.start_date),
      endDate: dayOf(row.end_date),
      registrationDeadline: dayOf(row.registration_deadline),
      maxTeams: row.max_teams,
      approvedTeams: approved,
      entryFee: Number(row.entry_fee),
      prizeInfo: row.prize_info,
      status: row.status,
      canRegister: await this.acceptsRegistration(row),
    };
  }

  private async find(id: number, publicOnly: boolean) {
    const row = await this.prisma.tournaments.findFirst({
      where: { id: BigInt(id), ...(publicOnly ? { status: { in: PUBLIC_STATUSES } } : {}) },
    });
    if (!row) throw apiError(404, "tournament_not_found", "Không tìm thấy giải đấu.");
    return row;
  }

  private async teamNames(ids: bigint[]) {
    const rows = await this.prisma.teams.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, name: true, code: true, leader_customer_id: true },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async presentMatches(rows: MatchRow[]) {
    const teams = await this.teamNames(rows.flatMap((row) => [row.team_a_id, row.team_b_id]));
    return rows.map((row) => ({
      id: Number(row.id),
      round: row.round,
      teamAId: Number(row.team_a_id),
      teamA: teams.get(row.team_a_id)?.name ?? null,
      teamBId: Number(row.team_b_id),
      teamB: teams.get(row.team_b_id)?.name ?? null,
      scheduledAt: iso(row.scheduled_at),
      venue: row.venue,
      scoreA: row.score_a,
      scoreB: row.score_b,
      status: row.status,
    }));
  }

  /** Bảng xếp hạng của các đội đã duyệt: điểm, hiệu số, bàn thắng */
  async standings(tournamentId: bigint) {
    const approved = await this.prisma.tournament_teams.findMany({
      where: { tournament_id: tournamentId, status: "approved" },
    });
    const teams = await this.teamNames(approved.map((row) => row.team_id));
    const rows = new Map(
      approved.map((row) => [
        row.team_id,
        {
          teamId: Number(row.team_id),
          teamName: teams.get(row.team_id)?.name ?? null,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDiff: 0,
          points: 0,
        },
      ]),
    );
    const matches = await this.prisma.tournament_matches.findMany({
      where: { tournament_id: tournamentId, status: "finished" },
    });
    for (const match of matches) {
      const sides: [bigint, number, number][] = [
        [match.team_a_id, match.score_a ?? 0, match.score_b ?? 0],
        [match.team_b_id, match.score_b ?? 0, match.score_a ?? 0],
      ];
      for (const [teamId, goalsFor, goalsAgainst] of sides) {
        const row = rows.get(teamId);
        if (!row) continue;
        row.played += 1;
        row.goalsFor += goalsFor;
        row.goalsAgainst += goalsAgainst;
        if (goalsFor > goalsAgainst) {
          row.won += 1;
          row.points += 3;
        } else if (goalsFor === goalsAgainst) {
          row.drawn += 1;
          row.points += 1;
        } else {
          row.lost += 1;
        }
      }
    }
    return [...rows.values()]
      .map((row) => ({ ...row, goalDiff: row.goalsFor - row.goalsAgainst }))
      .sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor);
  }

  /* ---------- Công khai và khách ---------- */

  async publicList(query: z.infer<typeof tournamentPublicQuery>) {
    const where: Prisma.tournamentsWhereInput = {
      status: query.status ?? { in: PUBLIC_STATUSES },
    };
    const [total, rows] = await Promise.all([
      this.prisma.tournaments.count({ where }),
      this.prisma.tournaments.findMany({
        where,
        orderBy: [{ start_date: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    // Giải đang mở đăng ký lên đầu như 365sport
    const items = await Promise.all(rows.map((row) => this.summary(row)));
    items.sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
    return { items, total, page: query.page, limit: query.limit };
  }

  async publicGet(id: number) {
    const row = await this.find(id, true);
    const approved = await this.prisma.tournament_teams.findMany({
      where: { tournament_id: row.id, status: "approved" },
    });
    const teams = await this.teamNames(approved.map((item) => item.team_id));
    const matches = await this.prisma.tournament_matches.findMany({
      where: { tournament_id: row.id },
      orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
    });
    return {
      ...(await this.summary(row)),
      description: row.description,
      teams: approved.map((item) => ({
        teamId: Number(item.team_id),
        name: teams.get(item.team_id)?.name ?? null,
        code: teams.get(item.team_id)?.code ?? null,
      })),
      matches: await this.presentMatches(matches),
      standings: await this.standings(row.id),
    };
  }

  /** Trưởng nhóm đăng ký đội; khoá giải để hai đội cuối đăng ký cùng lúc không vượt số đội tối đa */
  async register(id: number, customerId: string, teamCode: string) {
    const team = await this.prisma.teams.findUnique({ where: { code: teamCode.toUpperCase() } });
    if (!team) throw apiError(404, "team_not_found", "Không tìm thấy nhóm.");
    if (team.leader_customer_id !== customerId) {
      throw apiError(403, "not_team_leader", "Chỉ trưởng nhóm mới đăng ký được cho nhóm.");
    }
    if (team.status !== "active") {
      throw apiError(422, "team_inactive", "Nhóm này đã giải tán.");
    }
    const tournament = await this.find(id, true);
    const registration = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select id from tournaments where id = ${tournament.id} for update`;
      const locked = await tx.tournaments.findUniqueOrThrow({ where: { id: tournament.id } });
      if (!(await this.acceptsRegistration(locked, tx))) {
        throw apiError(422, "registration_closed", "Giải đã đóng đăng ký hoặc đã đủ đội.");
      }
      const existing = await tx.tournament_teams.findUnique({
        where: { tournament_id_team_id: { tournament_id: tournament.id, team_id: team.id } },
      });
      if (existing?.status === "rejected") {
        throw apiError(422, "registration_rejected", "Ban tổ chức đã từ chối đội này.");
      }
      if (existing) throw apiError(409, "already_registered", "Đội này đã đăng ký giải.");
      return tx.tournament_teams.create({
        data: {
          tournament_id: tournament.id,
          team_id: team.id,
          registered_by: customerId,
          status: "pending",
        },
      });
    });
    return { status: registration.status, entryFee: Number(tournament.entry_fee) };
  }

  /** Rút đăng ký khi còn chờ duyệt */
  async cancel(id: number, customerId: string, teamCode: string) {
    const team = await this.prisma.teams.findUnique({ where: { code: teamCode.toUpperCase() } });
    if (!team || team.leader_customer_id !== customerId) {
      throw apiError(404, "registration_not_found", "Không tìm thấy đăng ký.");
    }
    const row = await this.prisma.tournament_teams.findUnique({
      where: { tournament_id_team_id: { tournament_id: BigInt(id), team_id: team.id } },
    });
    if (!row) throw apiError(404, "registration_not_found", "Không tìm thấy đăng ký.");
    if (row.status !== "pending") {
      throw apiError(422, "registration_locked", "Chỉ rút được đăng ký đang chờ duyệt.");
    }
    await this.prisma.tournament_teams.delete({ where: { id: row.id } });
    return { ok: true as const };
  }

  /** Đăng ký của các nhóm tôi làm trưởng nhóm */
  async mine(customerId: string) {
    const teams = await this.prisma.teams.findMany({
      where: { leader_customer_id: customerId },
      select: { id: true, name: true, code: true },
    });
    const rows = await this.prisma.tournament_teams.findMany({
      where: { team_id: { in: teams.map((team) => team.id) } },
      orderBy: { id: "desc" },
    });
    const tournaments = await this.prisma.tournaments.findMany({
      where: { id: { in: rows.map((row) => row.tournament_id) } },
    });
    const byTournament = new Map(tournaments.map((row) => [row.id, row]));
    const byTeam = new Map(teams.map((team) => [team.id, team]));
    return {
      items: rows.flatMap((row) => {
        const tournament = byTournament.get(row.tournament_id);
        if (!tournament) return [];
        return [
          {
            tournamentId: Number(row.tournament_id),
            title: tournament.title,
            teamCode: byTeam.get(row.team_id)?.code ?? null,
            teamName: byTeam.get(row.team_id)?.name ?? null,
            status: row.status,
            feePaid: row.fee_paid,
            entryFee: Number(tournament.entry_fee),
            startDate: dayOf(tournament.start_date),
          },
        ];
      }),
    };
  }

  /* ---------- Admin ---------- */

  async adminList(query: z.infer<typeof tournamentAdminQuery>) {
    const where: Prisma.tournamentsWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { title: { contains: query.search, mode: "insensitive" } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.tournaments.count({ where }),
      this.prisma.tournaments.findMany({
        where,
        orderBy: { start_date: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      items: await Promise.all(rows.map((row) => this.summary(row))),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async adminGet(id: number) {
    const row = await this.find(id, false);
    return {
      ...(await this.summary(row)),
      description: row.description,
      standings: await this.standings(row.id),
    };
  }

  async save(id: number | null, body: TournamentBody) {
    if (body.partnerId) {
      const partner = await this.prisma.partners.findUnique({
        where: { id: body.partnerId },
        select: { id: true },
      });
      if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    }
    const data = {
      partner_id: body.partnerId ?? null,
      title: body.title,
      description: body.description,
      location: body.location,
      banner: body.banner,
      start_date: dateValue(body.startDate),
      end_date: dateValue(body.endDate),
      registration_deadline: dateValue(body.registrationDeadline),
      max_teams: body.maxTeams,
      entry_fee: body.entryFee,
      prize_info: body.prizeInfo,
      status: body.status,
      updated_at: new Date(),
    };
    if (id === null) {
      return this.summary(await this.prisma.tournaments.create({ data }));
    }
    await this.find(id, false);
    return this.summary(await this.prisma.tournaments.update({ where: { id: BigInt(id) }, data }));
  }

  /** Đã có đội được duyệt hoặc có trận thì không xoá, chỉ huỷ giải */
  async remove(id: number) {
    const row = await this.find(id, false);
    const [approved, matches] = await Promise.all([
      this.prisma.tournament_teams.count({ where: { tournament_id: row.id, status: "approved" } }),
      this.prisma.tournament_matches.count({ where: { tournament_id: row.id } }),
    ]);
    if (approved > 0 || matches > 0) {
      throw apiError(
        409,
        "tournament_in_use",
        "Giải đã có đội được duyệt hoặc có trận đấu, không xoá được. Hãy chuyển sang đã huỷ.",
      );
    }
    await this.prisma.tournaments.delete({ where: { id: row.id } });
    return { ok: true as const };
  }

  async registrations(id: number, status?: string) {
    const row = await this.find(id, false);
    const rows = await this.prisma.tournament_teams.findMany({
      where: { tournament_id: row.id, ...(status ? { status } : {}) },
      orderBy: { id: "asc" },
    });
    const teams = await this.teamNames(rows.map((item) => item.team_id));
    const leaders = await this.prisma.customers.findMany({
      where: { id: { in: [...teams.values()].map((team) => team.leader_customer_id) } },
      select: { id: true, full_name: true, phone: true },
    });
    const leaderById = new Map(leaders.map((leader) => [leader.id, leader]));
    return {
      items: rows.map((item) => {
        const team = teams.get(item.team_id);
        const leader = team ? leaderById.get(team.leader_customer_id) : undefined;
        return {
          id: Number(item.id),
          teamId: Number(item.team_id),
          teamName: team?.name ?? null,
          teamCode: team?.code ?? null,
          leaderName: leader?.full_name ?? null,
          leaderPhone: leader?.phone ?? null,
          status: item.status,
          feePaid: item.fee_paid,
          note: item.note,
          createdAt: item.created_at.toISOString(),
        };
      }),
    };
  }

  /** Duyệt hoặc từ chối đăng ký; duyệt phải còn chỗ trong số đội tối đa */
  async decide(id: number, registrationId: number, input: z.infer<typeof decideRegistrationBody>) {
    const row = await this.find(id, false);
    const registration = await this.prisma.tournament_teams.findFirst({
      where: { id: BigInt(registrationId), tournament_id: row.id },
    });
    if (!registration) throw apiError(404, "registration_not_found", "Không tìm thấy đăng ký.");
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select id from tournaments where id = ${row.id} for update`;
      if (input.decision === "approved" && registration.status !== "approved") {
        const approved = await tx.tournament_teams.count({
          where: { tournament_id: row.id, status: "approved" },
        });
        if (approved >= row.max_teams) {
          throw apiError(422, "tournament_full", "Giải đã đủ số đội tối đa.");
        }
      }
      return tx.tournament_teams.update({
        where: { id: registration.id },
        data: {
          status: input.decision,
          ...(input.feePaid !== undefined ? { fee_paid: input.feePaid } : {}),
          ...(input.note !== undefined ? { note: input.note || null } : {}),
          updated_at: new Date(),
        },
      });
    });
    return { id: Number(updated.id), status: updated.status, feePaid: updated.fee_paid };
  }

  async matches(id: number) {
    const row = await this.find(id, false);
    const rows = await this.prisma.tournament_matches.findMany({
      where: { tournament_id: row.id },
      orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
    });
    return { items: await this.presentMatches(rows) };
  }

  /** Lưu trận: hai đội khác nhau và đều là đội đã duyệt; có đủ tỉ số hai bên thì trận đã kết thúc */
  async saveMatch(id: number, matchId: number | null, body: MatchBody) {
    const row = await this.find(id, false);
    const existing = matchId
      ? await this.prisma.tournament_matches.findFirst({
          where: { id: BigInt(matchId), tournament_id: row.id },
        })
      : null;
    if (matchId && !existing) throw apiError(404, "match_not_found", "Không tìm thấy trận đấu.");
    if (body.teamAId === body.teamBId) {
      throw apiError(422, "match_same_team", "Trận đấu cần hai đội khác nhau.");
    }
    const approved = await this.prisma.tournament_teams.findMany({
      where: { tournament_id: row.id, status: "approved" },
      select: { team_id: true },
    });
    const ids = new Set(approved.map((item) => Number(item.team_id)));
    if (!ids.has(body.teamAId) || !ids.has(body.teamBId)) {
      throw apiError(
        422,
        "match_team_not_approved",
        "Cả hai đội phải là đội đã được duyệt của giải.",
      );
    }
    const scoreA = body.scoreA ?? null;
    const scoreB = body.scoreB ?? null;
    if ((scoreA === null) !== (scoreB === null)) {
      throw apiError(422, "match_score_incomplete", "Nhập tỉ số cho cả hai đội.");
    }
    const data = {
      round: body.round,
      team_a_id: BigInt(body.teamAId),
      team_b_id: BigInt(body.teamBId),
      scheduled_at: body.scheduledAt ? new Date(body.scheduledAt) : null,
      venue: body.venue,
      score_a: scoreA,
      score_b: scoreB,
      status: scoreA !== null ? "finished" : "scheduled",
      updated_at: new Date(),
    };
    const saved = existing
      ? await this.prisma.tournament_matches.update({ where: { id: existing.id }, data })
      : await this.prisma.tournament_matches.create({ data: { ...data, tournament_id: row.id } });
    return (await this.presentMatches([saved]))[0];
  }

  async removeMatch(id: number, matchId: number) {
    const row = await this.find(id, false);
    const deleted = await this.prisma.tournament_matches.deleteMany({
      where: { id: BigInt(matchId), tournament_id: row.id },
    });
    if (deleted.count === 0) throw apiError(404, "match_not_found", "Không tìm thấy trận đấu.");
    return { ok: true as const };
  }
}
