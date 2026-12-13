import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

type FundRow = Prisma.booking_fundsGetPayload<object>;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MIN_AMOUNT = 1000;

const minute = z.coerce.number().int().min(0).max(1440);
export const fundBody = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Tên quỹ tối thiểu 3 ký tự.")
    .max(150, "Tên quỹ tối đa 150 ký tự."),
  note: z
    .string()
    .trim()
    .max(1000, "Ghi chú tối đa 1000 ký tự.")
    .nullish()
    .transform((value) => value || null),
  targetAmount: z.coerce
    .number()
    .int()
    .min(MIN_AMOUNT, "Mục tiêu tối thiểu 1.000 đ.")
    .max(1_000_000_000),
  bankBin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Mã BIN ngân hàng gồm 6 chữ số."),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,50}$/, "Số tài khoản không hợp lệ."),
  bankAccountHolder: z.string().trim().min(2, "Nhập tên chủ tài khoản.").max(150),
  courtId: z.coerce.number().int().positive().nullish(),
  unitId: z.coerce.number().int().positive().nullish(),
  slotDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
  slotStartMinute: minute.nullish(),
  slotEndMinute: minute.nullish(),
  teamCode: z.string().trim().length(8).nullish(),
});
export const contributionBody = z.object({
  amount: z.coerce.number().int().min(MIN_AMOUNT, "Số tiền tối thiểu 1.000 đ.").max(1_000_000_000),
});
export const fundDecideMemberBody = z.object({ decision: z.enum(["approved", "rejected"]) });
export const fundDecideContributionBody = z.object({ decision: z.enum(["confirmed", "rejected"]) });
export const fundMessageBody = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Nhập nội dung tin nhắn.")
    .max(1000, "Tin nhắn tối đa 1000 ký tự."),
});
export const fundMessagesQuery = z.object({
  afterId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const fundAdminQuery = zPage.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["collecting", "closed"]).optional(),
});

const newCode = () =>
  Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(
    "",
  );
const iso = (value: Date | null) => value?.toISOString() ?? null;
const nameOf = (customer?: { full_name: string | null; phone: string } | null) =>
  customer?.full_name || customer?.phone || "Khách hàng";
const hhmm = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

/**
 * Quỹ nhóm góp tiền đặt sân (như `BookingFundController` của 365sport). Trưởng nhóm tạo quỹ kèm tài khoản cá nhân, thành viên
 * (xin vào bằng mã hoặc cả nhóm được thêm sẵn khi tạo từ một đội) chuyển khoản trực tiếp theo VietQR rồi gửi biên lai,
 * trưởng nhóm tự xác nhận. Tiền KHÔNG đi qua hệ thống và quỹ không giữ chỗ khung giờ.
 */
@Injectable()
export class FundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PrivateFilesService,
  ) {}

  private async customers(ids: string[]) {
    const rows = await this.prisma.customers.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, full_name: true, phone: true },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async collected(fundId: bigint) {
    const sum = await this.prisma.booking_fund_contributions.aggregate({
      where: { fund_id: fundId, status: "confirmed" },
      _sum: { amount: true },
    });
    return sum._sum.amount ?? 0;
  }

  /** Mô tả sân, giờ và ngày dự định đặt (chỉ để thành viên biết đang góp cho buổi nào) */
  private async slotLabel(fund: FundRow) {
    const [court, unit] = await Promise.all([
      fund.court_id
        ? this.prisma.courts.findUnique({ where: { id: fund.court_id }, select: { name: true } })
        : null,
      fund.unit_id
        ? this.prisma.court_units.findUnique({
            where: { id: fund.unit_id },
            select: { name: true },
          })
        : null,
    ]);
    const parts: string[] = [];
    if (court) parts.push(unit ? `${court.name} - ${unit.name}` : court.name);
    if (fund.slot_start_minute !== null && fund.slot_end_minute !== null) {
      parts.push(`${hhmm(fund.slot_start_minute)}-${hhmm(fund.slot_end_minute)}`);
    }
    if (fund.slot_date) {
      parts.push(fund.slot_date.toISOString().slice(0, 10).split("-").reverse().join("/"));
    }
    return { courtName: court?.name ?? null, slotLabel: parts.length ? parts.join(" · ") : null };
  }

  private async summarize(fund: FundRow, viewerId: string | null) {
    const [collected, slot, team, leader] = await Promise.all([
      this.collected(fund.id),
      this.slotLabel(fund),
      fund.team_id
        ? this.prisma.teams.findUnique({ where: { id: fund.team_id }, select: { name: true } })
        : null,
      this.prisma.customers.findUnique({
        where: { id: fund.leader_customer_id },
        select: { full_name: true, phone: true },
      }),
    ]);
    return {
      id: Number(fund.id),
      code: fund.invite_code,
      title: fund.title,
      note: fund.note,
      ...slot,
      teamName: team?.name ?? null,
      leaderName: nameOf(leader),
      targetAmount: fund.target_amount,
      collectedAmount: collected,
      progressPercent: Math.min(100, Math.floor((collected * 100) / fund.target_amount)),
      status: fund.status,
      isLeader: viewerId !== null && fund.leader_customer_id === viewerId,
      createdAt: fund.created_at.toISOString(),
      closedAt: iso(fund.closed_at),
    };
  }

  private async find(code: string) {
    const fund = await this.prisma.booking_funds.findUnique({
      where: { invite_code: code.toUpperCase() },
    });
    if (!fund) throw apiError(404, "fund_not_found", "Không tìm thấy quỹ nhóm này.");
    return fund;
  }

  private assertLeader(fund: FundRow, me: string) {
    if (fund.leader_customer_id !== me) {
      throw apiError(403, "not_fund_leader", "Chỉ trưởng nhóm mới thực hiện được thao tác này.");
    }
  }

  private async membership(fundId: bigint, me: string) {
    return this.prisma.booking_fund_members.findUnique({
      where: { fund_id_customer_id: { fund_id: fundId, customer_id: me } },
    });
  }

  /** Trưởng nhóm hoặc thành viên đã được duyệt */
  private async assertMember(fund: FundRow, me: string, message: string) {
    if (fund.leader_customer_id === me) return;
    if ((await this.membership(fund.id, me))?.status !== "approved") {
      throw apiError(403, "not_fund_member", message);
    }
  }

  /* ---------- Đọc ---------- */

  async mine(me: string) {
    const joinedRows = await this.prisma.booking_fund_members.findMany({
      where: { customer_id: me, status: "approved" },
      select: { fund_id: true },
    });
    const [led, joined] = await Promise.all([
      this.prisma.booking_funds.findMany({
        where: { leader_customer_id: me },
        orderBy: { created_at: "desc" },
      }),
      this.prisma.booking_funds.findMany({
        where: { id: { in: joinedRows.map((row) => row.fund_id) } },
        orderBy: { created_at: "desc" },
      }),
    ]);
    return {
      led: await Promise.all(led.map((fund) => this.summarize(fund, me))),
      joined: await Promise.all(joined.map((fund) => this.summarize(fund, me))),
    };
  }

  /** Xem trước quỹ từ mã mời: ai có mã cũng xin vào được, nhưng chưa thấy tài khoản hay khoản góp */
  async get(code: string, me: string) {
    const fund = await this.find(code);
    const payload = await this.summarize(fund, me);
    const isLeader = payload.isLeader;
    const member = isLeader ? null : await this.membership(fund.id, me);
    const approved = isLeader || member?.status === "approved";
    const base = { ...payload, membershipStatus: isLeader ? "leader" : (member?.status ?? null) };
    if (!approved) return base;

    const remaining = Math.max(0, fund.target_amount - payload.collectedAmount);
    const bank = {
      bankBin: fund.bank_bin,
      bankAccountNumber: fund.bank_account_number,
      bankAccountHolder: fund.bank_account_holder,
    };
    const qrUrl =
      fund.status === "collecting"
        ? `https://img.vietqr.io/image/${fund.bank_bin}-${fund.bank_account_number}-compact2.png?${new URLSearchParams(
            {
              amount: String(remaining),
              addInfo: fund.invite_code,
              accountName: fund.bank_account_holder,
            },
          )}`
        : null;

    const rows = await this.prisma.booking_fund_contributions.findMany({
      where: { fund_id: fund.id, ...(isLeader ? {} : { customer_id: me }) },
      orderBy: { id: "desc" },
    });
    const members = isLeader
      ? await this.prisma.booking_fund_members.findMany({
          where: { fund_id: fund.id },
          orderBy: [{ requested_at: "desc" }],
        })
      : [];
    const people = await this.customers([
      ...rows.map((row) => row.customer_id),
      ...members.map((row) => row.customer_id),
    ]);
    return {
      ...base,
      ...bank,
      qrUrl,
      contributions: rows.map((row) => ({
        id: Number(row.id),
        customerId: row.customer_id,
        name: nameOf(people.get(row.customer_id)),
        amount: row.amount,
        status: row.status,
        createdAt: row.created_at.toISOString(),
      })),
      members: members.map((row) => ({
        id: Number(row.id),
        customerId: row.customer_id,
        name: nameOf(people.get(row.customer_id)),
        phone: people.get(row.customer_id)?.phone ?? null,
        status: row.status,
        requestedAt: iso(row.requested_at),
      })),
    };
  }

  /* ---------- Ghi ---------- */

  async create(me: string, input: z.infer<typeof fundBody>) {
    if ((input.slotStartMinute ?? null) !== null && (input.slotEndMinute ?? null) !== null) {
      if (input.slotEndMinute! <= input.slotStartMinute!) {
        throw apiError(422, "invalid_slot", "Giờ kết thúc phải sau giờ bắt đầu.");
      }
    }
    let courtId = input.courtId ? BigInt(input.courtId) : null;
    let unitId = input.unitId ? BigInt(input.unitId) : null;
    if (
      courtId &&
      !(await this.prisma.courts.count({ where: { id: courtId, deleted_at: null } }))
    ) {
      throw apiError(422, "court_not_found", "Không tìm thấy chi nhánh sân đã chọn.");
    }
    if (unitId) {
      const unit = await this.prisma.court_units.findUnique({
        where: { id: unitId },
        select: { court_id: true },
      });
      // Sân chơi không thuộc chi nhánh đã chọn thì bỏ, như 365sport
      if (!unit || (courtId && unit.court_id !== courtId)) unitId = null;
      else courtId ??= unit.court_id;
    }

    let team: { id: bigint; leader_customer_id: string } | null = null;
    if (input.teamCode) {
      const row = await this.prisma.teams.findFirst({
        where: { code: input.teamCode.toUpperCase(), status: "active" },
      });
      const isMember =
        row &&
        (row.leader_customer_id === me ||
          (await this.prisma.team_members.count({
            where: { team_id: row.id, customer_id: me, status: "approved" },
          })) > 0);
      if (!row || !isMember) {
        throw apiError(
          422,
          "team_not_allowed",
          "Chỉ tạo quỹ cho nhóm đang hoạt động mà bạn là thành viên.",
        );
      }
      team = row;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newCode();
      if (
        await this.prisma.booking_funds.findUnique({
          where: { invite_code: code },
          select: { id: true },
        })
      ) {
        continue;
      }
      const fund = await this.prisma.$transaction(async (tx) => {
        const created = await tx.booking_funds.create({
          data: {
            leader_customer_id: me,
            team_id: team?.id ?? null,
            invite_code: code,
            title: input.title,
            note: input.note,
            target_amount: input.targetAmount,
            court_id: courtId,
            unit_id: unitId,
            slot_date: input.slotDate ? new Date(`${input.slotDate}T00:00:00Z`) : null,
            slot_start_minute: input.slotStartMinute ?? null,
            slot_end_minute: input.slotEndMinute ?? null,
            bank_bin: input.bankBin,
            bank_account_number: input.bankAccountNumber,
            bank_account_holder: input.bankAccountHolder.toUpperCase(),
          },
        });
        if (team) {
          // Cả nhóm vào quỹ ngay, không cần duyệt từng người
          const members = await tx.team_members.findMany({
            where: { team_id: team.id, status: "approved" },
            select: { customer_id: true },
          });
          const ids = [
            ...new Set([team.leader_customer_id, ...members.map((m) => m.customer_id)]),
          ].filter((id) => id !== me);
          if (ids.length) {
            await tx.booking_fund_members.createMany({
              data: ids.map((customer_id) => ({
                fund_id: created.id,
                customer_id,
                status: "approved",
                requested_at: new Date(),
                decided_at: new Date(),
              })),
              skipDuplicates: true,
            });
          }
        }
        return created;
      });
      return this.summarize(fund, me);
    }
    throw apiError(500, "fund_code_failed", "Không tạo được mã quỹ. Vui lòng thử lại.");
  }

  async join(code: string, me: string) {
    const fund = await this.find(code);
    if (fund.leader_customer_id === me) {
      throw apiError(422, "fund_leader", "Bạn là trưởng nhóm của quỹ này.");
    }
    if (fund.status !== "collecting") {
      throw apiError(422, "fund_closed", "Quỹ đã đóng, không nhận thêm thành viên.");
    }
    const existing = await this.membership(fund.id, me);
    if (existing) return { status: existing.status, created: false };
    const row = await this.prisma.booking_fund_members.create({
      data: { fund_id: fund.id, customer_id: me, status: "pending", requested_at: new Date() },
    });
    return { status: row.status, created: true };
  }

  async decideMember(
    code: string,
    me: string,
    memberId: number,
    decision: "approved" | "rejected",
  ) {
    const fund = await this.find(code);
    this.assertLeader(fund, me);
    const row = await this.prisma.booking_fund_members.findFirst({
      where: { id: BigInt(memberId), fund_id: fund.id },
    });
    if (!row) throw apiError(404, "member_not_found", "Không tìm thấy yêu cầu tham gia.");
    const updated = await this.prisma.booking_fund_members.update({
      where: { id: row.id },
      data: { status: decision, decided_at: new Date(), updated_at: new Date() },
    });
    return { status: updated.status };
  }

  async contribute(
    code: string,
    me: string,
    input: z.infer<typeof contributionBody>,
    file: { buffer: Buffer; size: number } | undefined,
  ) {
    const fund = await this.find(code);
    if (fund.status !== "collecting") throw apiError(422, "fund_closed", "Quỹ đã đóng.");
    if (fund.leader_customer_id === me) {
      throw apiError(422, "fund_leader", "Trưởng nhóm là người nhận tiền, không gửi biên lai.");
    }
    if ((await this.membership(fund.id, me))?.status !== "approved") {
      throw apiError(403, "not_fund_member", "Bạn chưa là thành viên được duyệt của quỹ này.");
    }
    const { path } = await this.files.saveProof(file);
    const row = await this.prisma.booking_fund_contributions.create({
      data: { fund_id: fund.id, customer_id: me, amount: input.amount, receipt_photo: path },
    });
    return { id: Number(row.id), status: row.status };
  }

  async decideContribution(
    code: string,
    me: string,
    id: number,
    decision: "confirmed" | "rejected",
  ) {
    const fund = await this.find(code);
    this.assertLeader(fund, me);
    const updated = await this.prisma.booking_fund_contributions.updateMany({
      where: { id: BigInt(id), fund_id: fund.id, status: "pending" },
      data: {
        status: decision,
        confirmed_at: decision === "confirmed" ? new Date() : null,
        updated_at: new Date(),
      },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.booking_fund_contributions.count({
        where: { id: BigInt(id), fund_id: fund.id },
      });
      if (!exists) throw apiError(404, "contribution_not_found", "Không tìm thấy khoản góp.");
      throw apiError(422, "contribution_decided", "Khoản góp này đã được xử lý trước đó.");
    }
    return { status: decision, collectedAmount: await this.collected(fund.id) };
  }

  /** Ảnh biên lai: chỉ trưởng nhóm và người góp xem được (tệp riêng tư) */
  async receipt(code: string, me: string, id: number) {
    const fund = await this.find(code);
    const row = await this.prisma.booking_fund_contributions.findFirst({
      where: { id: BigInt(id), fund_id: fund.id },
    });
    if (!row || (fund.leader_customer_id !== me && row.customer_id !== me)) {
      throw apiError(404, "contribution_not_found", "Không tìm thấy biên lai.");
    }
    return this.files.read(row.receipt_photo);
  }

  async close(code: string, me: string) {
    const fund = await this.find(code);
    this.assertLeader(fund, me);
    if (fund.status !== "collecting") throw apiError(422, "fund_closed", "Quỹ đã đóng từ trước.");
    await this.prisma.booking_funds.update({
      where: { id: fund.id },
      data: { status: "closed", closed_at: new Date(), updated_at: new Date() },
    });
    return { ok: true };
  }

  /* ---------- Chat ---------- */

  private async present(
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

  async messages(code: string, me: string, query: z.infer<typeof fundMessagesQuery>) {
    const fund = await this.find(code);
    await this.assertMember(fund, me, "Bạn chưa phải thành viên được duyệt của quỹ này.");
    const rows = query.afterId
      ? await this.prisma.booking_fund_messages.findMany({
          where: { fund_id: fund.id, id: { gt: BigInt(query.afterId) } },
          orderBy: { id: "asc" },
          take: query.limit,
        })
      : (
          await this.prisma.booking_fund_messages.findMany({
            where: { fund_id: fund.id },
            orderBy: { id: "desc" },
            take: query.limit,
          })
        ).reverse();
    return { items: await this.present(rows, me) };
  }

  async send(code: string, me: string, body: string) {
    const fund = await this.find(code);
    await this.assertMember(fund, me, "Bạn chưa phải thành viên được duyệt của quỹ này.");
    const row = await this.prisma.booking_fund_messages.create({
      data: { fund_id: fund.id, customer_id: me, body },
    });
    return (await this.present([row], me))[0];
  }

  /* ---------- Admin (chỉ xem để tra soát, như BookingFundResource) ---------- */

  async adminList(query: z.infer<typeof fundAdminQuery>) {
    const matched = query.search
      ? (
          await this.prisma.customers.findMany({
            where: {
              OR: [
                { full_name: { contains: query.search, mode: "insensitive" } },
                { phone: { contains: query.search } },
              ],
            },
            select: { id: true },
            take: 100,
          })
        ).map((row) => row.id)
      : [];
    const where: Prisma.booking_fundsWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { invite_code: { contains: query.search.toUpperCase() } },
              { leader_customer_id: { in: matched } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.booking_funds.count({ where }),
      this.prisma.booking_funds.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    const leaders = await this.customers(rows.map((row) => row.leader_customer_id));
    const items = await Promise.all(rows.map((fund) => this.summarize(fund, null)));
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
    const fund = await this.prisma.booking_funds.findUnique({ where: { id: BigInt(id) } });
    if (!fund) throw apiError(404, "fund_not_found", "Không tìm thấy quỹ.");
    const [members, contributions] = await Promise.all([
      this.prisma.booking_fund_members.findMany({
        where: { fund_id: fund.id },
        orderBy: { requested_at: "desc" },
      }),
      this.prisma.booking_fund_contributions.findMany({
        where: { fund_id: fund.id },
        orderBy: { id: "desc" },
      }),
    ]);
    const people = await this.customers([
      fund.leader_customer_id,
      ...members.map((row) => row.customer_id),
      ...contributions.map((row) => row.customer_id),
    ]);
    return {
      ...(await this.summarize(fund, null)),
      leaderPhone: people.get(fund.leader_customer_id)?.phone ?? null,
      bankBin: fund.bank_bin,
      bankAccountNumber: fund.bank_account_number,
      bankAccountHolder: fund.bank_account_holder,
      members: members.map((row) => ({
        id: Number(row.id),
        name: nameOf(people.get(row.customer_id)),
        phone: people.get(row.customer_id)?.phone ?? null,
        status: row.status,
        requestedAt: iso(row.requested_at),
      })),
      contributions: contributions.map((row) => ({
        id: Number(row.id),
        name: nameOf(people.get(row.customer_id)),
        amount: row.amount,
        status: row.status,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }
}
