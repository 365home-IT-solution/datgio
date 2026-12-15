import { NotificationsService } from "../notifications/notifications.service.js";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { normalizePhone } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

type TeamRow = Prisma.teamsGetPayload<object>;
type MemberRow = Prisma.team_membersGetPayload<object>;
type Db = Prisma.TransactionClient;

/** Trần số thành viên (tính cả trưởng nhóm) và số nhóm một khách được làm trưởng nhóm, như 365sport */
const MAX_MEMBERS = 50;
const MAX_LED_TEAMS = 10;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const teamBody = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên nhóm tối thiểu 2 ký tự.")
    .max(100, "Tên nhóm tối đa 100 ký tự."),
  description: z
    .string()
    .trim()
    .max(500, "Mô tả tối đa 500 ký tự.")
    .nullish()
    .transform((value) => value || null),
});
export const teamUpdateBody = teamBody.partial();
export const inviteBody = z.object({ phone: z.string().trim().min(9).max(20) });
export const respondBody = z.object({ decision: z.enum(["accept", "decline"]) });
export const decideBody = z.object({ decision: z.enum(["approved", "rejected"]) });
export const messageBody = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Nhập nội dung tin nhắn.")
    .max(1000, "Tin nhắn tối đa 1000 ký tự."),
});
export const messagesQuery = z.object({
  beforeId: z.coerce.number().int().positive().optional(),
  afterId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export const teamAdminQuery = zPage.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "disbanded"]).optional(),
});

const newCode = () =>
  Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(
    "",
  );

const iso = (value: Date | null) => value?.toISOString() ?? null;
const nameOf = (customer?: { full_name: string | null; phone: string } | null) =>
  customer?.full_name || customer?.phone || "Khách hàng";

/**
 * Đội nhóm (như `TeamController` và `TeamChatController` của 365sport): khách tạo nhóm, người khác vào bằng mã (xin vào,
 * trưởng nhóm duyệt) hoặc được trưởng nhóm mời theo số điện thoại (người được mời đồng ý). Trưởng nhóm không có dòng trong
 * `team_members`. Chat nhóm đọc theo kiểu hỏi lại (`afterId`), chưa có thời gian thực.
 */
@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  /* ---------- Đọc ---------- */

  private async customers(ids: string[]) {
    const rows = await this.prisma.customers.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, full_name: true, phone: true },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async summarize(team: TeamRow, viewerId: string | null) {
    const isLeader = viewerId !== null && team.leader_customer_id === viewerId;
    const [leader, approved, row, pending] = await Promise.all([
      this.prisma.customers.findUnique({
        where: { id: team.leader_customer_id },
        select: { full_name: true, phone: true },
      }),
      this.prisma.team_members.count({ where: { team_id: team.id, status: "approved" } }),
      viewerId && !isLeader
        ? this.prisma.team_members.findUnique({
            where: { team_id_customer_id: { team_id: team.id, customer_id: viewerId } },
            select: { status: true },
          })
        : null,
      isLeader
        ? this.prisma.team_members.count({ where: { team_id: team.id, status: "pending" } })
        : null,
    ]);
    return {
      id: Number(team.id),
      code: team.code,
      name: team.name,
      description: team.description,
      status: team.status,
      leaderName: nameOf(leader),
      memberCount: approved + 1,
      isLeader,
      /** leader, approved, pending, invited, rejected, declined hoặc null (chưa liên quan) */
      myStatus: isLeader ? "leader" : (row?.status ?? null),
      pendingCount: pending,
      createdAt: team.created_at.toISOString(),
    };
  }

  private async findActive(code: string) {
    const team = await this.prisma.teams.findFirst({
      where: { code: code.toUpperCase(), status: "active" },
    });
    if (!team) throw apiError(404, "team_not_found", "Không tìm thấy nhóm.");
    return team;
  }

  private assertLeader(team: TeamRow, me: string) {
    if (team.leader_customer_id !== me) {
      throw apiError(403, "not_team_leader", "Chỉ trưởng nhóm mới làm được việc này.");
    }
  }

  private async isMember(team: TeamRow, me: string) {
    if (team.leader_customer_id === me) return true;
    const row = await this.prisma.team_members.findUnique({
      where: { team_id_customer_id: { team_id: team.id, customer_id: me } },
      select: { status: true },
    });
    return row?.status === "approved";
  }

  /** Các nhóm của tôi: làm trưởng nhóm hoặc đã tham gia */
  async mine(me: string) {
    const teams = await this.prisma.teams.findMany({
      where: {
        status: "active",
        OR: [{ leader_customer_id: me }, { id: { in: await this.memberTeamIds(me, "approved") } }],
      },
      orderBy: { created_at: "desc" },
    });
    return { items: await Promise.all(teams.map((team) => this.summarize(team, me))) };
  }

  private async memberTeamIds(me: string, status: string) {
    const rows = await this.prisma.team_members.findMany({
      where: { customer_id: me, status },
      select: { team_id: true },
    });
    return rows.map((row) => row.team_id);
  }

  /** Yêu cầu xin vào nhóm tôi đã gửi (pending) hoặc lời mời tôi nhận được (invited) */
  async pendingFor(me: string, status: "pending" | "invited") {
    const rows = await this.prisma.team_members.findMany({
      where: { customer_id: me, status },
      orderBy: { requested_at: "desc" },
    });
    const teams = await this.prisma.teams.findMany({
      where: { id: { in: rows.map((row) => row.team_id) }, status: "active" },
    });
    const byId = new Map(teams.map((team) => [team.id, team]));
    const inviters = await this.customers(
      rows.flatMap((row) => (row.invited_by_customer_id ? [row.invited_by_customer_id] : [])),
    );
    const items = [];
    for (const row of rows) {
      const team = byId.get(row.team_id);
      if (!team) continue;
      items.push({
        memberId: Number(row.id),
        status: row.status,
        requestedAt: iso(row.requested_at),
        invitedBy:
          status === "invited" && row.invited_by_customer_id
            ? nameOf(inviters.get(row.invited_by_customer_id))
            : null,
        team: await this.summarize(team, me),
      });
    }
    return { items };
  }

  private memberRows(
    rows: MemberRow[],
    people: Map<string, { full_name: string | null; phone: string }>,
  ) {
    return rows.map((row) => ({
      memberId: Number(row.id),
      customerId: row.customer_id,
      name: nameOf(people.get(row.customer_id)),
      phone: people.get(row.customer_id)?.phone ?? null,
      requestedAt: iso(row.requested_at),
    }));
  }

  /**
   * Chi tiết nhóm theo vai trò: người ngoài chỉ thấy bản xem trước; thành viên thấy thêm danh sách thành viên; trưởng nhóm
   * thấy thêm số điện thoại, yêu cầu chờ duyệt và lời mời đã gửi.
   */
  async get(code: string, me: string) {
    const team = await this.findActive(code);
    const payload = await this.summarize(team, me);
    if (!(await this.isMember(team, me))) return payload;
    const isLeader = team.leader_customer_id === me;
    const approved = await this.prisma.team_members.findMany({
      where: { team_id: team.id, status: "approved" },
      orderBy: { decided_at: "asc" },
    });
    const people = await this.customers([
      team.leader_customer_id,
      ...approved.map((row) => row.customer_id),
    ]);
    const members = [
      {
        memberId: null as number | null,
        customerId: team.leader_customer_id,
        name: nameOf(people.get(team.leader_customer_id)),
        phone: isLeader ? (people.get(team.leader_customer_id)?.phone ?? null) : null,
        isLeader: true,
        joinedAt: team.created_at.toISOString(),
      },
      ...approved.map((row) => ({
        memberId: Number(row.id),
        customerId: row.customer_id,
        name: nameOf(people.get(row.customer_id)),
        phone: isLeader ? (people.get(row.customer_id)?.phone ?? null) : null,
        isLeader: false,
        joinedAt: iso(row.decided_at),
      })),
    ];
    if (!isLeader) return { ...payload, members };
    const waiting = await this.prisma.team_members.findMany({
      where: { team_id: team.id, status: { in: ["pending", "invited"] } },
      orderBy: { requested_at: "desc" },
    });
    const waitingPeople = await this.customers(waiting.map((row) => row.customer_id));
    return {
      ...payload,
      members,
      pendingRequests: this.memberRows(
        waiting.filter((row) => row.status === "pending"),
        waitingPeople,
      ),
      invited: this.memberRows(
        waiting.filter((row) => row.status === "invited"),
        waitingPeople,
      ),
    };
  }

  /** Xem trước nhóm từ mã mời (công khai): không lộ số điện thoại hay danh sách thành viên */
  async preview(code: string) {
    const team = await this.findActive(code);
    const summary = await this.summarize(team, null);
    return {
      code: summary.code,
      name: summary.name,
      description: summary.description,
      leaderName: summary.leaderName,
      memberCount: summary.memberCount,
    };
  }

  /** Nội dung chia sẻ lời mời: mã nhóm và câu mời có sẵn; thành viên nào cũng chia sẻ được */
  async share(code: string, me: string) {
    const team = await this.findActive(code);
    if (!(await this.isMember(team, me))) {
      throw apiError(403, "not_team_member", "Chỉ thành viên mới chia sẻ được nhóm này.");
    }
    return {
      code: team.code,
      name: team.name,
      shareText: `Tham gia nhóm "${team.name}" của mình nhé! Mã nhóm: ${team.code}`,
    };
  }

  /* ---------- Ghi ---------- */

  async create(me: string, input: z.infer<typeof teamBody>) {
    const led = await this.prisma.teams.count({
      where: { leader_customer_id: me, status: "active" },
    });
    if (led >= MAX_LED_TEAMS) {
      throw apiError(
        422,
        "too_many_teams",
        `Bạn chỉ làm trưởng nhóm tối đa ${MAX_LED_TEAMS} nhóm.`,
      );
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newCode();
      if (await this.prisma.teams.findUnique({ where: { code }, select: { id: true } })) continue;
      const team = await this.prisma.teams.create({
        data: {
          leader_customer_id: me,
          code,
          name: input.name,
          description: input.description,
        },
      });
      return this.summarize(team, me);
    }
    throw apiError(500, "team_code_failed", "Không tạo được mã nhóm. Vui lòng thử lại.");
  }

  async update(code: string, me: string, input: z.infer<typeof teamUpdateBody>) {
    const team = await this.findActive(code);
    this.assertLeader(team, me);
    const updated = await this.prisma.teams.update({
      where: { id: team.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        updated_at: new Date(),
      },
    });
    return this.summarize(updated, me);
  }

  /** Số thành viên đang ở trong nhóm, tính cả trưởng nhóm */
  private async size(db: Db, teamId: bigint) {
    return (await db.team_members.count({ where: { team_id: teamId, status: "approved" } })) + 1;
  }

  /** Chốt một dòng thành viên thành approved, có khoá nhóm để hai người cuối vào cùng lúc không vượt trần */
  private async approve(team: TeamRow, row: MemberRow, actor: "member" | "leader") {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select id from teams where id = ${team.id} for update`;
      if ((await this.size(tx, team.id)) >= MAX_MEMBERS) {
        throw apiError(422, "team_full", "Nhóm đã đủ thành viên.");
      }
      await tx.team_members.update({
        where: { id: row.id },
        data: { status: "approved", decided_at: new Date(), updated_at: new Date() },
      });
    });
    // Như 365sport: người tự vào (nhận lời mời hoặc vào thẳng) thì báo trưởng nhóm; trưởng nhóm duyệt hoặc mời thì báo người được vào
    if (actor === "member") {
      await this.notify.teamEvent(team.id, "member_joined", row.customer_id);
    } else {
      await this.notify.teamEvent(team.id, "request_approved", team.leader_customer_id, {
        targetId: row.customer_id,
      });
    }
    return { status: "approved" as const };
  }

  private memberOf(teamId: bigint, customerId: string) {
    return this.prisma.team_members.findUnique({
      where: { team_id_customer_id: { team_id: teamId, customer_id: customerId } },
    });
  }

  /** Xin vào nhóm bằng mã; đang được mời thì vào luôn, gửi lại không tạo trùng */
  async join(code: string, me: string) {
    const team = await this.findActive(code);
    if (team.leader_customer_id === me) {
      throw apiError(422, "already_leader", "Bạn là trưởng nhóm của nhóm này.");
    }
    const row = await this.memberOf(team.id, me);
    if (row?.status === "approved") {
      throw apiError(422, "already_member", "Bạn đã ở trong nhóm này.");
    }
    if (row?.status === "rejected") {
      throw apiError(422, "request_rejected", "Trưởng nhóm đã từ chối yêu cầu trước đó của bạn.");
    }
    if (row?.status === "invited") return this.approve(team, row, "member");
    if (row?.status === "pending") return { status: "pending" as const };
    if ((await this.size(this.prisma, team.id)) >= MAX_MEMBERS) {
      throw apiError(422, "team_full", "Nhóm đã đủ thành viên.");
    }
    const now = new Date();
    await this.prisma.team_members.upsert({
      where: { team_id_customer_id: { team_id: team.id, customer_id: me } },
      create: {
        team_id: team.id,
        customer_id: me,
        status: "pending",
        requested_at: now,
      },
      update: {
        status: "pending",
        invited_by_customer_id: null,
        requested_at: now,
        decided_at: null,
        updated_at: now,
      },
    });
    await this.notify.teamEvent(team.id, "join_request", me);
    return { status: "pending" as const };
  }

  async cancelRequest(code: string, me: string) {
    const team = await this.findActive(code);
    const deleted = await this.prisma.team_members.deleteMany({
      where: { team_id: team.id, customer_id: me, status: "pending" },
    });
    if (deleted.count === 0) {
      throw apiError(404, "request_not_found", "Bạn chưa có yêu cầu nào gửi tới nhóm này.");
    }
    return { ok: true as const };
  }

  async respond(code: string, me: string, decision: "accept" | "decline") {
    const team = await this.findActive(code);
    const row = await this.memberOf(team.id, me);
    if (!row || row.status !== "invited") {
      throw apiError(404, "invitation_not_found", "Bạn không có lời mời nào vào nhóm này.");
    }
    if (decision === "decline") {
      await this.prisma.team_members.update({
        where: { id: row.id },
        data: { status: "declined", decided_at: new Date(), updated_at: new Date() },
      });
      return { status: "declined" as const };
    }
    return this.approve(team, row, "member");
  }

  /** Trưởng nhóm mời một khách theo số điện thoại; người đã xin vào mà được mời thì vào luôn */
  async invite(code: string, me: string, phoneInput: string) {
    const team = await this.findActive(code);
    this.assertLeader(team, me);
    const phone = normalizePhone(phoneInput);
    const target = phone
      ? await this.prisma.customers.findFirst({
          where: { phone, status: "active", deleted_at: null },
          select: { id: true },
        })
      : null;
    if (!target) {
      throw apiError(404, "customer_not_found", "Không có tài khoản nào dùng số điện thoại này.");
    }
    if (target.id === me) {
      throw apiError(422, "already_leader", "Bạn là trưởng nhóm của nhóm này.");
    }
    const row = await this.memberOf(team.id, target.id);
    if (row?.status === "approved") {
      throw apiError(422, "already_member", "Người này đã ở trong nhóm.");
    }
    if (row?.status === "invited") return { status: "invited" as const };
    if ((await this.size(this.prisma, team.id)) >= MAX_MEMBERS) {
      throw apiError(422, "team_full", "Nhóm đã đủ thành viên.");
    }
    if (row?.status === "pending") return this.approve(team, row, "leader");
    const now = new Date();
    await this.prisma.team_members.upsert({
      where: { team_id_customer_id: { team_id: team.id, customer_id: target.id } },
      create: {
        team_id: team.id,
        customer_id: target.id,
        status: "invited",
        invited_by_customer_id: me,
        requested_at: now,
      },
      update: {
        status: "invited",
        invited_by_customer_id: me,
        requested_at: now,
        decided_at: null,
        updated_at: now,
      },
    });
    await this.notify.teamEvent(team.id, "invite", me, { targetId: target.id });
    return { status: "invited" as const };
  }

  /** Trưởng nhóm duyệt hoặc từ chối yêu cầu xin vào nhóm */
  async decide(code: string, me: string, memberId: number, decision: "approved" | "rejected") {
    const team = await this.findActive(code);
    this.assertLeader(team, me);
    const row = await this.prisma.team_members.findFirst({
      where: { id: BigInt(memberId), team_id: team.id },
    });
    if (!row) throw apiError(404, "request_not_found", "Không tìm thấy yêu cầu tham gia.");
    if (row.status !== "pending") {
      throw apiError(422, "request_handled", "Yêu cầu này đã được xử lý.");
    }
    if (decision === "rejected") {
      await this.prisma.team_members.update({
        where: { id: row.id },
        data: { status: "rejected", decided_at: new Date(), updated_at: new Date() },
      });
      await this.notify.teamEvent(team.id, "request_rejected", me, { targetId: row.customer_id });
      return { status: "rejected" as const };
    }
    return this.approve(team, row, "leader");
  }

  /** Trưởng nhóm xoá thành viên, thu hồi lời mời hoặc bỏ yêu cầu */
  async removeMember(code: string, me: string, memberId: number) {
    const team = await this.findActive(code);
    this.assertLeader(team, me);
    const deleted = await this.prisma.team_members.deleteMany({
      where: { id: BigInt(memberId), team_id: team.id },
    });
    if (deleted.count === 0) throw apiError(404, "member_not_found", "Không tìm thấy thành viên.");
    return { ok: true as const };
  }

  /** Thành viên tự rời nhóm; trưởng nhóm không rời được, phải giải tán */
  async leave(code: string, me: string) {
    const team = await this.findActive(code);
    if (team.leader_customer_id === me) {
      throw apiError(
        422,
        "leader_cannot_leave",
        "Trưởng nhóm không rời nhóm được, hãy giải tán nhóm.",
      );
    }
    const deleted = await this.prisma.team_members.deleteMany({
      where: { team_id: team.id, customer_id: me, status: "approved" },
    });
    if (deleted.count === 0) {
      throw apiError(404, "not_team_member", "Bạn không phải thành viên của nhóm này.");
    }
    return { ok: true as const };
  }

  async disband(code: string, me: string) {
    const team = await this.findActive(code);
    this.assertLeader(team, me);
    await this.prisma.teams.update({
      where: { id: team.id },
      data: { status: "disbanded", disbanded_at: new Date(), updated_at: new Date() },
    });
    return { ok: true as const };
  }

  /* ---------- Chat ---------- */

  private async chatTeam(code: string, me: string) {
    const team = await this.findActive(code);
    if (!(await this.isMember(team, me))) {
      throw apiError(403, "not_team_member", "Chỉ thành viên mới dùng được chat nhóm.");
    }
    return team;
  }

  private async presentMessages(
    rows: { id: bigint; customer_id: string; body: string; created_at: Date }[],
    me: string,
  ) {
    const people = await this.customers(rows.map((row) => row.customer_id));
    return rows.map((row) => ({
      id: Number(row.id),
      customerId: row.customer_id,
      name: nameOf(people.get(row.customer_id)),
      body: row.body,
      isMine: row.customer_id === me,
      createdAt: row.created_at.toISOString(),
    }));
  }

  /** Tin nhắn theo thứ tự cũ đến mới; `afterId` lấy tin mới hơn để hỏi lại, `beforeId` lấy tin cũ hơn */
  async messages(code: string, me: string, query: z.infer<typeof messagesQuery>) {
    const team = await this.chatTeam(code, me);
    const rows = query.afterId
      ? await this.prisma.team_messages.findMany({
          where: { team_id: team.id, id: { gt: BigInt(query.afterId) } },
          orderBy: { id: "asc" },
          take: query.limit,
        })
      : (
          await this.prisma.team_messages.findMany({
            where: {
              team_id: team.id,
              ...(query.beforeId ? { id: { lt: BigInt(query.beforeId) } } : {}),
            },
            orderBy: { id: "desc" },
            take: query.limit,
          })
        ).reverse();
    return { items: await this.presentMessages(rows, me) };
  }

  async send(code: string, me: string, body: string) {
    const team = await this.chatTeam(code, me);
    const row = await this.prisma.team_messages.create({
      data: { team_id: team.id, customer_id: me, body },
    });
    await this.notify.teamEvent(team.id, "message", me, { text: body });
    return (await this.presentMessages([row], me))[0];
  }

  /* ---------- Admin ---------- */

  /** Danh sách nhóm để tra soát khi có khiếu nại */
  async adminList(query: z.infer<typeof teamAdminQuery>) {
    const phone = query.search ? normalizePhone(query.search) : null;
    const where: Prisma.teamsWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { code: { contains: query.search.toUpperCase() } },
              {
                leader_customer_id: {
                  in: (
                    await this.prisma.customers.findMany({
                      where: {
                        OR: [
                          { full_name: { contains: query.search, mode: "insensitive" } },
                          ...(phone ? [{ phone }] : []),
                        ],
                      },
                      select: { id: true },
                      take: 100,
                    })
                  ).map((row) => row.id),
                },
              },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.teams.count({ where }),
      this.prisma.teams.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    const items = await Promise.all(rows.map((team) => this.summarize(team, null)));
    const leaders = await this.customers(rows.map((row) => row.leader_customer_id));
    return {
      items: items.map((item, index) => ({
        ...item,
        leaderPhone: leaders.get(rows[index].leader_customer_id)?.phone ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async adminGet(id: number) {
    const team = await this.prisma.teams.findUnique({ where: { id: BigInt(id) } });
    if (!team) throw apiError(404, "team_not_found", "Không tìm thấy nhóm.");
    const rows = await this.prisma.team_members.findMany({
      where: { team_id: team.id },
      orderBy: [{ status: "asc" }, { requested_at: "desc" }],
    });
    const people = await this.customers([
      team.leader_customer_id,
      ...rows.map((row) => row.customer_id),
    ]);
    const leader = people.get(team.leader_customer_id);
    return {
      ...(await this.summarize(team, null)),
      leaderPhone: leader?.phone ?? null,
      leaderId: team.leader_customer_id,
      disbandedAt: iso(team.disbanded_at),
      members: rows.map((row) => ({
        memberId: Number(row.id),
        customerId: row.customer_id,
        name: nameOf(people.get(row.customer_id)),
        phone: people.get(row.customer_id)?.phone ?? null,
        status: row.status,
        requestedAt: iso(row.requested_at),
        decidedAt: iso(row.decided_at),
      })),
    };
  }
}
