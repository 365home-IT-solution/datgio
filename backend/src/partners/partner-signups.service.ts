import { NotificationsService } from "../notifications/notifications.service.js";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { hashPassword, normalizePhone } from "../auth/credentials.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";
import { PartnerSubscriptionsService, addMonths } from "./partner-subscriptions.service.js";
import { SubscriptionPlansService } from "./subscription-plans.service.js";

/** Số tháng dùng thử mặc định khi gói không đặt riêng (config/subscription.php của 365sport) */
const DEFAULT_TRIAL_MONTHS = 1;
const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const signupBody = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập tên cơ sở.").max(255),
  partnerType: z.enum(["court"]).default("court"),
  representativeName: z.string().trim().min(2, "Vui lòng nhập tên người đại diện.").max(255),
  phone: z.string().trim().min(1, "Vui lòng nhập số điện thoại."),
  email: z.string().trim().email("Vui lòng nhập email hợp lệ.").max(255),
  address: z.string().trim().max(255).nullish(),
  note: z.string().trim().max(1000).nullish(),
});
export const signupQuery = zPage.extend({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});
export const approveBody = z.object({
  planId: z.number().int().positive().nullish(),
  trialMonths: z.number().int().min(0).max(24).nullish(),
});
export const rejectBody = z.object({
  reason: z.string().trim().min(1, "Vui lòng nhập lý do.").max(1000),
});

const INCLUDE = {
  partner_subscriptions: { include: { subscription_plans: { select: { name: true } } } },
} satisfies Prisma.partnersInclude;

type Row = Prisma.partnersGetPayload<{ include: typeof INCLUDE }>;

const toDto = (row: Row) => ({
  id: row.id,
  name: row.name,
  partnerType: row.partner_type,
  representativeName: row.representative_name,
  phone: row.phone,
  email: row.email,
  address: row.address,
  status: row.verification_status as "pending" | "approved" | "rejected",
  note: row.verification_note,
  submittedAt:
    row.verification_submitted_at?.toISOString() ?? row.created_at?.toISOString() ?? null,
  verifiedAt: row.verified_at?.toISOString() ?? null,
  planName: row.partner_subscriptions?.subscription_plans.name ?? null,
  expiresAt: row.partner_subscriptions?.expires_at?.toISOString() ?? null,
});

/**
 * Đăng ký đối tác công khai rồi admin duyệt (như PartnerOnboardingService của 365sport): duyệt thì tạo tài khoản chủ
 * đăng nhập bằng số điện thoại với mật khẩu tạm (hiện một lần cho admin) và tặng gói dùng thử.
 */
@Injectable()
export class PartnerSignupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: SubscriptionPlansService,
    private readonly subscriptions: PartnerSubscriptionsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Mã tra cứu trạng thái đăng ký: chỉ lưu bản băm (khách giữ mã gốc), như `onboarding_token` của 365sport */
  private static hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  /** Khách gửi đăng ký: chưa có tài khoản, chờ admin duyệt. Trả mã để tra cứu trạng thái sau này */
  async submit(body: z.infer<typeof signupBody>) {
    const phone = normalizePhone(body.phone);
    if (!phone) throw apiError(422, "invalid_phone", "Số điện thoại không hợp lệ.");
    const taken = await this.prisma.users.count({ where: { phone, deleted_at: null } });
    const pending = await this.prisma.partners.count({
      where: { phone, deleted_at: null, verification_status: { in: ["pending", "approved"] } },
    });
    if (taken + pending > 0) {
      throw apiError(
        409,
        "phone_taken",
        "Số điện thoại này đã đăng ký. Vui lòng đăng nhập hoặc liên hệ công ty.",
      );
    }
    const email = body.email.toLowerCase();
    const emailTaken =
      (await this.prisma.users.count({ where: { email, deleted_at: null } })) +
      (await this.prisma.partners.count({
        where: {
          email,
          deleted_at: null,
          verification_status: { in: ["pending", "approved"] },
        },
      }));
    if (emailTaken > 0) {
      throw apiError(
        409,
        "email_taken",
        "Email này đã được dùng cho một tài khoản khác. Vui lòng dùng email khác.",
      );
    }
    const token = randomBytes(24).toString("hex");
    const now = new Date();
    await this.prisma.partners.create({
      data: {
        id: randomUUID(),
        onboarding_token: PartnerSignupsService.hashToken(token),
        name: body.name,
        partner_type: body.partnerType,
        representative_name: body.representativeName,
        phone,
        email,
        address: body.address ?? null,
        verification_status: "pending",
        verification_submitted_at: now,
        verification_note: body.note ?? null,
        is_active: false,
        created_at: now,
        updated_at: now,
      },
    });
    await this.notifications.toSuperAdmins(
      "Đối tác đăng ký mới chờ duyệt",
      `${body.name} (${body.representativeName}, ${phone}) vừa gửi đăng ký hợp tác.`,
      "info",
      "/admin/partner-signups/",
    );
    return { ok: true, token };
  }

  /** Tra cứu trạng thái đăng ký bằng mã đã trả lúc đăng ký; chỉ trả thông tin tối thiểu, lý do chỉ khi bị từ chối */
  async statusByToken(token: string) {
    const row = await this.prisma.partners.findFirst({
      where: { onboarding_token: PartnerSignupsService.hashToken(token), deleted_at: null },
      select: {
        name: true,
        verification_status: true,
        verification_submitted_at: true,
        verified_at: true,
        verification_note: true,
        created_at: true,
      },
    });
    if (!row) throw apiError(404, "signup_not_found", "Không tìm thấy đăng ký với mã này.");
    const status = row.verification_status as "pending" | "approved" | "rejected";
    return {
      name: row.name,
      status,
      submittedAt: (row.verification_submitted_at ?? row.created_at)?.toISOString() ?? null,
      verifiedAt: row.verified_at?.toISOString() ?? null,
      rejectReason: status === "rejected" ? row.verification_note : null,
    };
  }

  async list(query: z.infer<typeof signupQuery>) {
    const base: Prisma.partnersWhereInput = { deleted_at: null, is_platform_partner: false };
    const where: Prisma.partnersWhereInput = {
      ...base,
      ...(query.status ? { verification_status: query.status } : {}),
    };
    const [rows, total, pending] = await Promise.all([
      this.prisma.partners.findMany({
        where,
        include: INCLUDE,
        orderBy: { created_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.partners.count({ where }),
      this.prisma.partners.count({ where: { ...base, verification_status: "pending" } }),
    ]);
    return { items: rows.map(toDto), total, pending, page: query.page, limit: query.limit };
  }

  /** Duyệt: bật đối tác, tạo tài khoản chủ, gán gói dùng thử. Trả mật khẩu tạm đúng một lần. */
  async approve(id: string, adminId: string, body: z.infer<typeof approveBody>) {
    const partner = await this.prisma.partners.findFirst({ where: { id, deleted_at: null } });
    if (!partner) throw apiError(404, "not_found", "Không tìm thấy đăng ký.");
    if (partner.verification_status !== "pending") {
      throw apiError(409, "not_pending", "Đăng ký này không ở trạng thái chờ duyệt.");
    }
    const phone = partner.phone ? normalizePhone(partner.phone) : null;
    if (!phone) throw apiError(422, "invalid_phone", "Đăng ký thiếu số điện thoại hợp lệ.");
    if ((await this.prisma.users.count({ where: { phone, deleted_at: null } })) > 0) {
      throw apiError(409, "phone_taken", "Số điện thoại đã có tài khoản khác.");
    }
    const plan = body.planId
      ? await this.prisma.subscription_plans.findUnique({ where: { id: BigInt(body.planId) } })
      : await this.plans.defaultPlan();
    if (!plan) throw apiError(422, "no_plan", "Chưa có gói dịch vụ nào đang bán để gán dùng thử.");
    const eligible = await this.trialEligible(partner);
    const months = eligible ? (body.trialMonths ?? (plan.trial_months || DEFAULT_TRIAL_MONTHS)) : 0;
    const password = Array.from(
      { length: 10 },
      () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)],
    ).join("");
    const passwordHash = await hashPassword(password);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.partners.update({
        where: { id },
        data: {
          verification_status: "approved",
          verified_at: now,
          verified_by: adminId,
          verification_note: null,
          is_active: true,
          updated_at: now,
        },
      });
      // Tài khoản đã xoá mềm từ trước vẫn giữ email, số điện thoại: giải phóng để không vướng ràng buộc duy nhất
      await tx.users.updateMany({
        where: {
          deleted_at: { not: null },
          OR: [{ email: partner.email }, { phone }],
        },
        data: { email: null, phone: null },
      });
      await tx.users.create({
        data: {
          id: randomUUID(),
          full_name: partner.representative_name,
          phone,
          phone_verified_at: now,
          email: partner.email,
          partner_id: id,
          password: passwordHash,
          created_at: now,
          updated_at: now,
        },
      });
      await tx.partner_status_logs.create({
        data: {
          partner_id: id,
          from_status: partner.verification_status,
          to_status: "approved",
          changed_by: adminId,
          created_at: now,
          updated_at: now,
        },
      });
      // Đã từng dùng thử: vẫn tạo tài khoản nhưng gói hết hạn ngay, đối tác phải chọn gói và thanh toán
      await this.subscriptions.assignPlan(
        tx,
        id,
        plan.id,
        months > 0 ? addMonths(now, months) : now,
        months > 0,
      );
    });
    return { ok: true, phone, password, trialMonths: months, planName: plan.name };
  }

  /** Tặng dùng thử một lần: chưa có đối tác khác (kể cả đã xoá) cùng SĐT hoặc email từng có gói */
  private async trialEligible(partner: { id: string; phone: string | null; email: string | null }) {
    const same = [
      ...(partner.phone ? [{ phone: partner.phone }] : []),
      ...(partner.email ? [{ email: partner.email }] : []),
    ];
    if (same.length === 0) return true;
    const used = await this.prisma.partners.count({
      where: {
        id: { not: partner.id },
        OR: same,
        AND: { OR: [{ deleted_at: { not: null } }, { partner_subscriptions: { isNot: null } }] },
      },
    });
    return used === 0;
  }

  async reject(id: string, adminId: string, body: z.infer<typeof rejectBody>) {
    const partner = await this.prisma.partners.findFirst({ where: { id, deleted_at: null } });
    if (!partner) throw apiError(404, "not_found", "Không tìm thấy đăng ký.");
    if (partner.verification_status !== "pending") {
      throw apiError(409, "not_pending", "Chỉ từ chối được đăng ký đang chờ duyệt.");
    }
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.partners.update({
        where: { id },
        data: {
          verification_status: "rejected",
          verification_note: body.reason,
          is_active: false,
          updated_at: now,
        },
      }),
      this.prisma.partner_status_logs.create({
        data: {
          partner_id: id,
          from_status: "pending",
          to_status: "rejected",
          note: body.reason,
          changed_by: adminId,
          created_at: now,
          updated_at: now,
        },
      }),
    ]);
    return { ok: true };
  }
}
