import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { hashPassword } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../rooms/values.js";

const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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

export const partnersQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  active: z.enum(["1", "0"]).optional(),
});

export const partnerProfileBody = z.object({
  name: z.string().trim().min(2, "Nhập tên cơ sở.").max(255),
  representativeName: text(255),
  representativePosition: text(100),
  representativeDob: date,
  representativeIdNumber: text(255),
  representativeIdIssuedAt: date,
  representativeIdIssuedPlace: text(255),
  email: z.string().trim().email("Email không hợp lệ.").max(255).nullish().or(z.literal("")),
  legalName: text(255),
  taxCode: text(255),
  businessLicenseDate: date,
  businessLicenseIssuer: text(255),
  address: text(255),
  bankName: text(255),
  bankBranch: text(255),
  bankAccountNumber: text(255),
  bankAccountHolder: text(255),
  isActive: z.boolean(),
});

const day = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;
const toDate = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

type Row = Prisma.partnersGetPayload<{
  include: {
    partner_subscriptions: { include: { subscription_plans: { select: { name: true } } } };
  };
}>;

const toDto = (row: Row) => ({
  id: row.id,
  name: row.name,
  partnerType: row.partner_type,
  phone: row.phone,
  email: row.email,
  isActive: row.is_active,
  representativeName: row.representative_name,
  representativePosition: row.representative_position,
  representativeDob: day(row.representative_date_of_birth),
  representativeIdNumber: row.representative_id_number,
  representativeIdIssuedAt: day(row.representative_id_issued_at),
  representativeIdIssuedPlace: row.representative_id_issued_place,
  legalName: row.legal_name,
  taxCode: row.tax_code,
  businessLicenseDate: day(row.business_license_date),
  businessLicenseIssuer: row.business_license_issuer,
  address: row.address,
  bankName: row.bank_name,
  bankBranch: row.bank_branch,
  bankAccountNumber: row.bank_account_number,
  bankAccountHolder: row.bank_account_holder,
  verifiedAt: row.verified_at?.toISOString() ?? null,
  planName: row.partner_subscriptions?.subscription_plans.name ?? null,
  expiresAt: row.partner_subscriptions?.expires_at?.toISOString() ?? null,
});

/**
 * Hồ sơ đối tác đã duyệt (như PartnerResource của 365sport): admin xem và sửa thông tin người đại diện, pháp lý,
 * ngân hàng, bật/tắt hoạt động và cấp lại mật khẩu tạm cho tài khoản chủ (hiện một lần, không gửi email).
 */
@Injectable()
export class PartnersAdminService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly include = {
    partner_subscriptions: { include: { subscription_plans: { select: { name: true } } } },
  } satisfies Prisma.partnersInclude;

  async list(query: z.infer<typeof partnersQuery>) {
    const where: Prisma.partnersWhereInput = {
      deleted_at: null,
      verification_status: "approved",
      ...(query.active && { is_active: query.active === "1" }),
      ...(query.q && {
        OR: [
          { name: { contains: query.q, mode: "insensitive" } },
          { phone: { contains: query.q } },
          { representative_name: { contains: query.q, mode: "insensitive" } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.partners.findMany({
        where,
        include: this.include,
        orderBy: { created_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.partners.count({ where }),
    ]);
    return { items: rows.map(toDto), total, page: query.page, limit: query.limit };
  }

  private async find(id: string) {
    const row = await this.prisma.partners.findFirst({
      where: { id, deleted_at: null, verification_status: "approved" },
      include: this.include,
    });
    if (!row) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    return row;
  }

  async update(id: string, body: z.infer<typeof partnerProfileBody>) {
    await this.find(id);
    const row = await this.prisma.partners.update({
      where: { id },
      data: {
        name: body.name,
        representative_name: body.representativeName,
        representative_position: body.representativePosition,
        representative_date_of_birth: toDate(body.representativeDob),
        representative_id_number: body.representativeIdNumber,
        representative_id_issued_at: toDate(body.representativeIdIssuedAt),
        representative_id_issued_place: body.representativeIdIssuedPlace,
        email: body.email || null,
        legal_name: body.legalName,
        tax_code: body.taxCode,
        business_license_date: toDate(body.businessLicenseDate),
        business_license_issuer: body.businessLicenseIssuer,
        address: body.address,
        bank_name: body.bankName,
        bank_branch: body.bankBranch,
        bank_account_number: body.bankAccountNumber,
        bank_account_holder: body.bankAccountHolder,
        is_active: body.isActive,
        updated_at: new Date(),
      },
      include: this.include,
    });
    return toDto(row);
  }

  /** Cấp lại mật khẩu tạm cho tài khoản chủ (người tạo sớm nhất của đối tác); mật khẩu cũ mất hiệu lực */
  async resetPassword(id: string) {
    await this.find(id);
    const owner = await this.prisma.users.findFirst({
      where: { partner_id: id, deleted_at: null },
      orderBy: { created_at: "asc" },
      select: { id: true, phone: true },
    });
    if (!owner) throw apiError(422, "owner_not_found", "Đối tác chưa có tài khoản chủ.");
    const password = Array.from(
      { length: 10 },
      () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)],
    ).join("");
    await this.prisma.users.update({
      where: { id: owner.id },
      data: { password: await hashPassword(password), updated_at: new Date() },
    });
    return { ok: true as const, phone: owner.phone, password };
  }
}
