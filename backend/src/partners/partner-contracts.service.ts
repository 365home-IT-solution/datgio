import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { hashPassword, verifyPassword } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { addMonths } from "./partner-subscriptions.service.js";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày có dạng YYYY-MM-DD.")
  .nullish()
  .transform((value) => value || null);

export const CONTRACT_STATUSES = ["draft", "active", "expired", "terminated"] as const;
export const VERSION_KINDS = ["contract", "appendix", "renewal", "termination"] as const;

export const termsBody = z.object({
  contractCode: text(255),
  contractType: text(20),
  contractStatus: z.enum(CONTRACT_STATUSES),
  signedAt: date,
  expiresAt: date,
  commissionRate: text(255),
  paymentCycle: z.enum(["weekly", "biweekly", "monthly"]),
  cancellationPolicy: text(5000),
});
export const versionBody = z.object({
  versionLabel: z.string().trim().min(1, "Nhập tên phiên bản.").max(255),
  kind: z.enum(VERSION_KINDS).default("contract"),
  changeNote: text(2000),
  content: z.string().trim().min(20, "Nội dung hợp đồng quá ngắn.").max(200_000),
});
export const renewBody = z.object({
  months: z.number().int().min(1).max(120),
  note: text(2000),
});
export const terminateBody = z.object({
  reason: z.string().trim().min(1, "Nhập lý do.").max(2000),
});
export const shareBody = z.object({
  expiresInDays: z.number().int().min(1).max(365).nullish(),
  password: z.string().min(4, "Mật khẩu tối thiểu 4 ký tự.").max(100).nullish().or(z.literal("")),
  maxDownloads: z.number().int().min(1).max(10000).nullish(),
});
export const signBody = z.object({
  signerName: z.string().trim().min(2, "Nhập họ tên người ký.").max(255),
  agree: z.literal(true, { error: "Cần xác nhận đã đọc và đồng ý." }),
});
export const shareViewQuery = z.object({ password: z.string().max(100).optional() });

const hashOf = (content: string) => createHash("sha256").update(content).digest("hex");
const newToken = () => randomBytes(24).toString("hex");
const day = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;
const toDate = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

type Version = Prisma.partner_contract_versionsGetPayload<object>;

const versionStatus = (row: Version) =>
  row.platform_signed_at && row.partner_signed_at
    ? ("signed" as const)
    : row.partner_signed_at
      ? ("partner_signed" as const)
      : ("pending" as const);

/**
 * Hợp đồng đối tác (như PartnerContractVersion của 365sport): điều khoản (mã, loại, hiệu lực, hoa hồng), các phiên bản
 * nội dung kèm mã băm chống sửa, đối tác xác nhận ký qua đường dẫn ký, nền tảng ký sau, gia hạn, chấm dứt và đường dẫn
 * chia sẻ có hạn và mật khẩu. Chưa làm: ký bằng OTP Zalo và ký số PDF (cần khoá Zalo và chứng thư số).
 */
@Injectable()
export class PartnerContractsService {
  constructor(private readonly prisma: PrismaService) {}

  private async partner(id: string) {
    const row = await this.prisma.partners.findFirst({
      where: { id, deleted_at: null, verification_status: "approved" },
    });
    if (!row) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    return row;
  }

  private versionDto = (row: Version) => ({
    id: Number(row.id),
    versionLabel: row.version_label,
    kind: row.kind,
    changeNote: row.change_note,
    contentHash: row.content_hash,
    integrityOk: row.content === null ? true : hashOf(row.content) === row.content_hash,
    status: versionStatus(row),
    signingToken: row.signing_token,
    partnerSignedAt: row.partner_signed_at?.toISOString() ?? null,
    partnerSignedByName: row.partner_signed_by_name,
    partnerSignedIp: row.partner_signed_ip,
    platformSignedAt: row.platform_signed_at?.toISOString() ?? null,
    createdAt: row.created_at?.toISOString() ?? null,
  });

  async get(partnerId: string) {
    const partner = await this.partner(partnerId);
    const [versions, links] = await Promise.all([
      this.prisma.partner_contract_versions.findMany({
        where: { partner_id: partnerId },
        orderBy: { id: "desc" },
      }),
      this.prisma.contract_share_links.findMany({
        where: { partner_id: partnerId },
        orderBy: { id: "desc" },
      }),
    ]);
    const label = new Map(versions.map((v) => [Number(v.id), v.version_label]));
    return {
      terms: {
        contractCode: partner.contract_code,
        contractType: partner.contract_type,
        contractStatus: partner.contract_status,
        signedAt: day(partner.contract_signed_at),
        expiresAt: day(partner.contract_expires_at),
        commissionRate: partner.commission_rate,
        paymentCycle: partner.payment_cycle,
        cancellationPolicy: partner.cancellation_policy,
      },
      versions: versions.map(this.versionDto),
      links: links.map((link) => ({
        id: Number(link.id),
        versionId: Number(link.partner_contract_version_id),
        versionLabel: label.get(Number(link.partner_contract_version_id)) ?? "",
        token: link.token,
        hasPassword: Boolean(link.password),
        expiresAt: link.expires_at?.toISOString() ?? null,
        maxDownloads: link.max_downloads === null ? null : Number(link.max_downloads),
        viewCount: Number(link.view_count),
        revokedAt: link.revoked_at?.toISOString() ?? null,
        createdAt: link.created_at?.toISOString() ?? null,
      })),
    };
  }

  async saveTerms(partnerId: string, body: z.infer<typeof termsBody>) {
    await this.partner(partnerId);
    await this.prisma.partners.update({
      where: { id: partnerId },
      data: {
        contract_code: body.contractCode,
        contract_type: body.contractType,
        contract_status: body.contractStatus,
        contract_signed_at: toDate(body.signedAt),
        contract_expires_at: toDate(body.expiresAt),
        commission_rate: body.commissionRate,
        payment_cycle: body.paymentCycle,
        cancellation_policy: body.cancellationPolicy,
        updated_at: new Date(),
      },
    });
    return (await this.get(partnerId)).terms;
  }

  async createVersion(user: AuthUser, partnerId: string, body: z.infer<typeof versionBody>) {
    await this.partner(partnerId);
    const now = new Date();
    const row = await this.prisma.partner_contract_versions.create({
      data: {
        partner_id: partnerId,
        version_label: body.versionLabel,
        kind: body.kind,
        change_note: body.changeNote,
        content: body.content,
        content_hash: hashOf(body.content),
        signing_token: newToken(),
        changed_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return this.versionDto(row);
  }

  /** Nền tảng ký sau khi đối tác đã xác nhận; ký xong cả hai bên thì hợp đồng chính có hiệu lực */
  async platformSign(
    user: AuthUser,
    partnerId: string,
    versionId: number,
    ip: string | null,
    ua: string | null,
  ) {
    await this.partner(partnerId);
    const row = await this.prisma.partner_contract_versions.findFirst({
      where: { id: BigInt(versionId), partner_id: partnerId },
    });
    if (!row) throw apiError(404, "version_not_found", "Không tìm thấy phiên bản.");
    if (!row.partner_signed_at) {
      throw apiError(409, "partner_not_signed", "Đối tác chưa xác nhận ký phiên bản này.");
    }
    if (row.platform_signed_at)
      throw apiError(409, "already_signed", "Nền tảng đã ký phiên bản này.");
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const signed = await tx.partner_contract_versions.update({
        where: { id: row.id },
        data: {
          platform_signed_at: now,
          platform_signed_by: user.id,
          platform_signed_ip: ip,
          platform_signed_user_agent: ua?.slice(0, 255) ?? null,
          platform_sign_method: "confirm",
          updated_at: now,
        },
      });
      if (row.kind === "contract") {
        await tx.partners.update({
          where: { id: partnerId },
          data: { contract_status: "active", contract_signed_at: now, updated_at: now },
        });
      }
      return signed;
    });
    return this.versionDto(updated);
  }

  /** Gia hạn: cộng thêm tháng vào ngày hết hạn hiện tại (hoặc từ hôm nay nếu đã hết) và ghi một phiên bản gia hạn */
  async renew(user: AuthUser, partnerId: string, body: z.infer<typeof renewBody>) {
    const partner = await this.partner(partnerId);
    if (partner.contract_status === "terminated") {
      throw apiError(409, "terminated", "Hợp đồng đã chấm dứt, không gia hạn được.");
    }
    const now = new Date();
    const base =
      partner.contract_expires_at && partner.contract_expires_at > now
        ? partner.contract_expires_at
        : now;
    const expiresAt = addMonths(base, body.months);
    const content = `Gia hạn hợp đồng thêm ${body.months} tháng, hiệu lực đến ${day(expiresAt)}.${
      body.note ? `\n${body.note}` : ""
    }`;
    await this.prisma.$transaction([
      this.prisma.partners.update({
        where: { id: partnerId },
        data: { contract_expires_at: expiresAt, contract_status: "active", updated_at: now },
      }),
      this.prisma.partner_contract_versions.create({
        data: {
          partner_id: partnerId,
          version_label: `Gia hạn ${day(now)}`,
          kind: "renewal",
          change_note: body.note,
          content,
          content_hash: hashOf(content),
          changed_by: user.id,
          created_at: now,
          updated_at: now,
        },
      }),
    ]);
    return (await this.get(partnerId)).terms;
  }

  async terminate(user: AuthUser, partnerId: string, body: z.infer<typeof terminateBody>) {
    const partner = await this.partner(partnerId);
    if (partner.contract_status === "terminated") {
      throw apiError(409, "terminated", "Hợp đồng đã chấm dứt.");
    }
    const now = new Date();
    const content = `Chấm dứt hợp đồng. Lý do: ${body.reason}`;
    await this.prisma.$transaction([
      this.prisma.partners.update({
        where: { id: partnerId },
        data: { contract_status: "terminated", updated_at: now },
      }),
      this.prisma.partner_contract_versions.create({
        data: {
          partner_id: partnerId,
          version_label: `Chấm dứt ${day(now)}`,
          kind: "termination",
          change_note: body.reason,
          content,
          content_hash: hashOf(content),
          changed_by: user.id,
          created_at: now,
          updated_at: now,
        },
      }),
    ]);
    return (await this.get(partnerId)).terms;
  }

  /* ---------- Đường dẫn chia sẻ ---------- */

  async createShare(
    user: AuthUser,
    partnerId: string,
    versionId: number,
    body: z.infer<typeof shareBody>,
  ) {
    await this.partner(partnerId);
    const version = await this.prisma.partner_contract_versions.findFirst({
      where: { id: BigInt(versionId), partner_id: partnerId },
      select: { id: true, content: true },
    });
    if (!version?.content)
      throw apiError(404, "version_not_found", "Không tìm thấy phiên bản có nội dung.");
    const token = newToken();
    const now = new Date();
    const link = await this.prisma.contract_share_links.create({
      data: {
        partner_id: partnerId,
        partner_contract_version_id: version.id,
        token,
        token_hash: createHash("sha256").update(token).digest("hex"),
        password: body.password ? await hashPassword(body.password) : null,
        expires_at: body.expiresInDays
          ? new Date(now.getTime() + body.expiresInDays * 86_400_000)
          : null,
        max_downloads: body.maxDownloads ? BigInt(body.maxDownloads) : null,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    return { id: Number(link.id), token };
  }

  async revokeShare(user: AuthUser, partnerId: string, linkId: number) {
    const done = await this.prisma.contract_share_links.updateMany({
      where: { id: BigInt(linkId), partner_id: partnerId, revoked_at: null },
      data: { revoked_at: new Date(), revoked_by: user.id, updated_at: new Date() },
    });
    if (done.count === 0)
      throw apiError(404, "link_not_found", "Không tìm thấy đường dẫn đang hiệu lực.");
    return { id: linkId };
  }

  /* ---------- Công khai ---------- */

  private async bySigningToken(token: string) {
    const row = await this.prisma.partner_contract_versions.findUnique({
      where: { signing_token: token },
      include: {
        partners: { select: { name: true, legal_name: true, representative_name: true } },
      },
    });
    if (!row) throw apiError(404, "contract_not_found", "Đường dẫn ký không đúng hoặc đã hết hạn.");
    return row;
  }

  async signingView(token: string) {
    const row = await this.bySigningToken(token);
    return {
      partnerName: row.partners.legal_name ?? row.partners.name,
      representativeName: row.partners.representative_name,
      versionLabel: row.version_label,
      kind: row.kind,
      content: row.content,
      contentHash: row.content_hash,
      integrityOk: row.content === null ? true : hashOf(row.content) === row.content_hash,
      partnerSignedAt: row.partner_signed_at?.toISOString() ?? null,
      partnerSignedByName: row.partner_signed_by_name,
    };
  }

  /** Đối tác xác nhận ký (ghi tên, IP, trình duyệt, mã băm nội dung lúc ký); chỉ ký được một lần và khi nội dung còn nguyên */
  async partnerSign(
    token: string,
    body: z.infer<typeof signBody>,
    ip: string | null,
    ua: string | null,
  ) {
    const row = await this.bySigningToken(token);
    if (row.content !== null && hashOf(row.content) !== row.content_hash) {
      throw apiError(409, "content_changed", "Nội dung hợp đồng đã bị thay đổi, không ký được.");
    }
    const now = new Date();
    const done = await this.prisma.partner_contract_versions.updateMany({
      where: { id: row.id, partner_signed_at: null },
      data: {
        partner_signed_at: now,
        partner_confirmed_at: now,
        partner_signed_by_name: body.signerName,
        partner_signed_ip: ip,
        partner_signed_user_agent: ua?.slice(0, 255) ?? null,
        partner_sign_method: "confirm",
        partner_sign_base_hash: row.content_hash,
        updated_at: now,
      },
    });
    if (done.count === 0) throw apiError(409, "already_signed", "Phiên bản này đã được ký.");
    return { ok: true as const, signedAt: now.toISOString() };
  }

  /** Xem hợp đồng qua đường dẫn chia sẻ: kiểm tra hiệu lực, hạn, mật khẩu, số lượt; ghi nhật ký truy cập */
  async shareView(
    token: string,
    password: string | undefined,
    ip: string | null,
    ua: string | null,
  ) {
    const link = await this.prisma.contract_share_links.findUnique({
      where: { token_hash: createHash("sha256").update(token).digest("hex") },
      include: {
        partner_contract_versions: true,
        partners: { select: { name: true, legal_name: true } },
      },
    });
    const now = new Date();
    if (!link || link.revoked_at || (link.expires_at && link.expires_at < now)) {
      throw apiError(404, "link_not_found", "Đường dẫn không đúng, đã hết hạn hoặc bị thu hồi.");
    }
    if (link.password) {
      if (!password) throw apiError(401, "password_required", "Đường dẫn này cần mật khẩu.");
      if (!(await verifyPassword(link.password, password)).ok) {
        throw apiError(401, "password_invalid", "Mật khẩu không đúng.");
      }
    }
    if (link.max_downloads !== null && link.view_count >= link.max_downloads) {
      throw apiError(410, "limit_reached", "Đường dẫn đã hết số lượt xem.");
    }
    await this.prisma.$transaction([
      this.prisma.contract_share_links.update({
        where: { id: link.id },
        data: { view_count: { increment: 1 }, last_accessed_at: now, updated_at: now },
      }),
      this.prisma.contract_share_link_accesses.create({
        data: {
          contract_share_link_id: link.id,
          action: "view",
          ip,
          user_agent: ua?.slice(0, 500) ?? null,
          created_at: now,
        },
      }),
    ]);
    const version = link.partner_contract_versions;
    return {
      partnerName: link.partners.legal_name ?? link.partners.name,
      versionLabel: version.version_label,
      kind: version.kind,
      content: version.content,
      contentHash: version.content_hash,
      partnerSignedAt: version.partner_signed_at?.toISOString() ?? null,
      platformSignedAt: version.platform_signed_at?.toISOString() ?? null,
    };
  }
}
