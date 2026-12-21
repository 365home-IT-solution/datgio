import { randomInt, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { hashPassword, normalizePhone } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { CCCD_PATH, PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { PartnerSignupsService, signupBody } from "./partner-signups.service.js";
import { zPage } from "../common/values.js";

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

/** Phần trăm giảm giá khách quen của đối tác: trống = theo cài đặt chung */
const loyaltyRate = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((value) =>
    value === undefined || value === null || value === "" ? null : Number(value),
  )
  .refine((value) => value === null || (Number.isFinite(value) && value >= 0 && value <= 100), {
    message: "Phần trăm giảm từ 0 đến 100.",
  });

/** Đường dẫn ảnh giấy tờ đã tải lên: không gửi = giữ nguyên, null = gỡ ảnh */
const idImage = z.string().regex(CCCD_PATH, "Đường dẫn ảnh không hợp lệ.").nullish();

/** Admin tạo thẳng một đối tác (không qua đăng ký): duyệt luôn, tạo tài khoản chủ và gói dùng thử như lúc duyệt đăng ký */
export const partnerCreateBody = signupBody.extend({
  planId: z.number().int().positive().nullish(),
  trialMonths: z.number().int().min(0).max(24).nullish(),
});

export const partnerProfileBody = z.object({
  name: z.string().trim().min(2, "Nhập tên cơ sở.").max(255),
  representativeName: text(255),
  representativePosition: text(100),
  representativeDob: date,
  representativeIdNumber: text(255),
  representativeIdIssuedAt: date,
  representativeIdIssuedPlace: text(255),
  representativeIdFront: idImage,
  representativeIdBack: idImage,
  representativePhoneSecondary: text(255),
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
  /** Cách thu tiền đặt sân; trống = chưa chọn (dùng tài khoản ngân hàng nếu có, không thì PayOS) */
  paymentMethodPreference: z
    .enum(["payos", "bank_transfer_sepay", "bank_transfer_manual", ""])
    .nullish()
    .transform((value) => value || null),
  /** Giảm giá khách quen: bật/tắt riêng; trống = theo cài đặt chung */
  loyaltyDiscountEnabled: z
    .union([z.boolean(), z.literal(""), z.null()])
    .optional()
    .transform((value) => (typeof value === "boolean" ? value : null)),
  loyaltyDiscountRate2ndOrder: loyaltyRate,
  loyaltyDiscountRate3rdPlus: loyaltyRate,
  isActive: z.boolean(),
});

export const DOCUMENT_KINDS = ["bank_card", "verification", "contract"] as const;
export const partnerDocumentBody = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  name: z.string().trim().min(1, "Nhập tên tài liệu.").max(255, "Tối đa 255 ký tự."),
  /** Đường dẫn tệp riêng tư vừa tải lên (`POST /media/invoice`: PDF hoặc ảnh) */
  path: z.string().trim().min(1, "Chưa có tệp tải lên.").max(255),
});

export const partnerUserBody = z.object({
  fullName: z.string().trim().min(2, "Nhập họ tên.").max(255),
  phone: z.string().trim().min(1, "Nhập số điện thoại."),
  email: z.string().trim().email("Email không hợp lệ.").max(255).nullish().or(z.literal("")),
});

const newPassword = () =>
  Array.from({ length: 10 }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");

const day = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;
const toDate = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

type Row = Prisma.partnersGetPayload<{
  include: {
    partner_subscriptions: { include: { subscription_plans: { select: { name: true } } } };
    _count: { select: { courts: true } };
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
  representativeIdFront: row.representative_id_front,
  representativeIdBack: row.representative_id_back,
  representativePhoneSecondary: row.representative_phone_secondary,
  legalName: row.legal_name,
  taxCode: row.tax_code,
  businessLicenseDate: day(row.business_license_date),
  businessLicenseIssuer: row.business_license_issuer,
  address: row.address,
  bankName: row.bank_name,
  bankBranch: row.bank_branch,
  bankAccountNumber: row.bank_account_number,
  bankAccountHolder: row.bank_account_holder,
  paymentMethodPreference: row.payment_method_preference,
  loyaltyDiscountEnabled: row.loyalty_discount_enabled,
  loyaltyDiscountRate2ndOrder:
    row.loyalty_discount_rate_2nd_order === null
      ? null
      : Number(row.loyalty_discount_rate_2nd_order),
  loyaltyDiscountRate3rdPlus:
    row.loyalty_discount_rate_3rd_plus === null ? null : Number(row.loyalty_discount_rate_3rd_plus),
  verifiedAt: row.verified_at?.toISOString() ?? null,
  planName: row.partner_subscriptions?.subscription_plans.name ?? null,
  expiresAt: row.partner_subscriptions?.expires_at?.toISOString() ?? null,
  /** Số sân đang có (chưa xoá) của đối tác */
  courtCount: row._count.courts,
});

const documentDto = (row: Prisma.partner_documentsGetPayload<object>) => ({
  id: Number(row.id),
  kind: row.kind,
  name: row.name,
  path: row.path,
  createdAt: row.created_at.toISOString(),
});

/**
 * Hồ sơ đối tác đã duyệt (như PartnerResource của 365sport): admin xem và sửa thông tin người đại diện, pháp lý,
 * ngân hàng, bật/tắt hoạt động và cấp lại mật khẩu tạm cho tài khoản chủ (hiện một lần, không gửi email).
 */
@Injectable()
export class PartnersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly signups: PartnerSignupsService,
    private readonly files: PrivateFilesService,
  ) {}

  private readonly include = {
    partner_subscriptions: { include: { subscription_plans: { select: { name: true } } } },
    _count: { select: { courts: { where: { deleted_at: null } } } },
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

  /** Tạo đối tác: đăng ký rồi duyệt ngay (mật khẩu tạm của tài khoản chủ trả một lần) */
  async create(adminId: string, body: z.infer<typeof partnerCreateBody>) {
    const { planId, trialMonths, ...signup } = body;
    await this.signups.submit(signup);
    const phone = normalizePhone(signup.phone);
    const created = await this.prisma.partners.findFirstOrThrow({
      where: { phone, deleted_at: null, verification_status: "pending" },
      orderBy: { created_at: "desc" },
      select: { id: true },
    });
    try {
      const result = await this.signups.approve(created.id, adminId, { planId, trialMonths });
      return { id: created.id, ...result };
    } catch (error) {
      // Duyệt lỗi (vd chưa có gói bán) thì bỏ hồ sơ vừa tạo để không để lại đăng ký treo
      await this.prisma.partners.delete({ where: { id: created.id } }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Xoá đối tác (xoá mềm): chỉ khi chưa còn sân nào. Tài khoản đăng nhập bị gỡ và số điện thoại, email được giải phóng để
   * đăng ký lại.
   */
  async remove(id: string) {
    await this.find(id);
    const courts = await this.prisma.courts.count({ where: { partner_id: id, deleted_at: null } });
    if (courts > 0) {
      throw apiError(
        409,
        "partner_has_courts",
        `Đối tác còn ${courts} sân. Chuyển hoặc xoá các sân trước khi xoá đối tác.`,
      );
    }
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.users.updateMany({
        where: { partner_id: id, deleted_at: null },
        data: { deleted_at: now, phone: null, email: null, updated_at: now },
      }),
      this.prisma.partners.update({
        where: { id },
        data: { deleted_at: now, is_active: false, updated_at: now },
      }),
    ]);
    return { id };
  }

  async update(
    id: string,
    body: z.infer<typeof partnerProfileBody>,
    adminId: string | null = null,
  ) {
    const current = await this.find(id);
    for (const path of [body.representativeIdFront, body.representativeIdBack]) {
      if (path) await this.files.assertExists(path);
    }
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
        representative_id_front: body.representativeIdFront,
        representative_id_back: body.representativeIdBack,
        representative_phone_secondary: body.representativePhoneSecondary,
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
        payment_method_preference: body.paymentMethodPreference,
        loyalty_discount_enabled: body.loyaltyDiscountEnabled,
        loyalty_discount_rate_2nd_order: body.loyaltyDiscountRate2ndOrder,
        loyalty_discount_rate_3rd_plus: body.loyaltyDiscountRate3rdPlus,
        is_active: body.isActive,
        updated_at: new Date(),
      },
      include: this.include,
    });
    if (body.isActive !== undefined && body.isActive !== current.is_active) {
      const now = new Date();
      await this.prisma.partner_status_logs.create({
        data: {
          partner_id: id,
          from_status: current.is_active ? "active" : "inactive",
          to_status: body.isActive ? "active" : "inactive",
          note: body.isActive ? "Bật lại hoạt động" : "Tạm dừng hoạt động",
          changed_by: adminId,
          created_at: now,
          updated_at: now,
        },
      });
    }
    return toDto(row);
  }

  /** Tài liệu của đối tác (thẻ ngân hàng, xác minh, hợp đồng đã ký), mới nhất trước */
  async documents(id: string) {
    await this.find(id);
    const rows = await this.prisma.partner_documents.findMany({
      where: { partner_id: id },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
    });
    return rows.map(documentDto);
  }

  async addDocument(id: string, adminId: string, body: z.infer<typeof partnerDocumentBody>) {
    await this.find(id);
    if (!/\.(jpg|png|webp|pdf)$/.test(body.path)) {
      throw apiError(422, "unsupported_file", "Chỉ nhận tệp PDF hoặc ảnh JPG, PNG, WebP.");
    }
    await this.files.assertExists(body.path);
    const row = await this.prisma.partner_documents.create({
      data: {
        partner_id: id,
        kind: body.kind,
        name: body.name,
        path: body.path,
        uploaded_by: adminId,
      },
    });
    return documentDto(row);
  }

  async removeDocument(id: string, documentId: number) {
    const row = await this.prisma.partner_documents.findFirst({
      where: { id: BigInt(documentId), partner_id: id },
      select: { id: true },
    });
    if (!row) throw apiError(404, "document_not_found", "Không tìm thấy tài liệu.");
    await this.prisma.partner_documents.delete({ where: { id: row.id } });
    return { id: documentId };
  }

  /** Lịch sử của hồ sơ: lúc đăng ký, các lần duyệt hoặc từ chối, bật hoặc tạm dừng hoạt động (mới nhất trước) */
  async history(id: string) {
    const partner = await this.find(id);
    const logs = await this.prisma.partner_status_logs.findMany({
      where: { partner_id: id },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      include: { users: { select: { full_name: true } } },
    });
    return {
      createdAt: partner.created_at?.toISOString() ?? null,
      items: logs.map((log) => ({
        id: Number(log.id),
        fromStatus: log.from_status,
        toStatus: log.to_status,
        note: log.note,
        changedBy: log.users?.full_name ?? null,
        createdAt: log.created_at?.toISOString() ?? null,
      })),
    };
  }

  /** Tài khoản chủ là tài khoản tạo sớm nhất của đối tác */
  private async ownerId(partnerId: string) {
    const owner = await this.prisma.users.findFirst({
      where: { partner_id: partnerId, deleted_at: null },
      orderBy: { created_at: "asc" },
      select: { id: true },
    });
    return owner?.id ?? null;
  }

  /** Cấp lại mật khẩu tạm cho tài khoản chủ; mật khẩu cũ mất hiệu lực */
  async resetPassword(id: string) {
    await this.find(id);
    const owner = await this.ownerId(id);
    if (!owner) throw apiError(422, "owner_not_found", "Đối tác chưa có tài khoản chủ.");
    return this.resetUser(id, owner);
  }

  /** Các tài khoản đăng nhập của đối tác (chủ và nhân viên) */
  async users(id: string) {
    await this.find(id);
    const rows = await this.prisma.users.findMany({
      where: { partner_id: id, deleted_at: null },
      orderBy: { created_at: "asc" },
      select: { id: true, full_name: true, phone: true, email: true, created_at: true },
    });
    return rows.map((row, index) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
      isOwner: index === 0,
      createdAt: row.created_at?.toISOString() ?? null,
    }));
  }

  /** Thêm nhân viên đối tác: đăng nhập bằng số điện thoại với mật khẩu tạm hiện một lần */
  async addUser(id: string, body: z.infer<typeof partnerUserBody>) {
    await this.find(id);
    const phone = normalizePhone(body.phone);
    if (!phone) throw apiError(422, "invalid_phone", "Số điện thoại không hợp lệ.");
    if ((await this.prisma.users.count({ where: { phone, deleted_at: null } })) > 0) {
      throw apiError(409, "phone_taken", "Số điện thoại đã có tài khoản khác.");
    }
    const password = newPassword();
    const now = new Date();
    const user = await this.prisma.users.create({
      data: {
        id: randomUUID(),
        full_name: body.fullName,
        phone,
        phone_verified_at: now,
        email: body.email || null,
        partner_id: id,
        password: await hashPassword(password),
        created_at: now,
        updated_at: now,
      },
      select: { id: true },
    });
    return { ok: true as const, id: user.id, phone, password };
  }

  private async resetUser(partnerId: string, userId: string) {
    const user = await this.prisma.users.findFirst({
      where: { id: userId, partner_id: partnerId, deleted_at: null },
      select: { id: true, phone: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy tài khoản.");
    const password = newPassword();
    await this.prisma.users.update({
      where: { id: user.id },
      data: { password: await hashPassword(password), updated_at: new Date() },
    });
    return { ok: true as const, phone: user.phone, password };
  }

  async resetUserPassword(id: string, userId: string) {
    await this.find(id);
    return this.resetUser(id, userId);
  }

  /** Gỡ tài khoản nhân viên (xoá mềm, số điện thoại dùng lại được); không gỡ tài khoản chủ */
  async removeUser(id: string, userId: string) {
    await this.find(id);
    if ((await this.ownerId(id)) === userId) {
      throw apiError(409, "owner_locked", "Không gỡ được tài khoản chủ của đối tác.");
    }
    const done = await this.prisma.users.updateMany({
      where: { id: userId, partner_id: id, deleted_at: null },
      data: { deleted_at: new Date() },
    });
    if (done.count === 0) throw apiError(404, "user_not_found", "Không tìm thấy tài khoản.");
    return { id: userId };
  }
}
