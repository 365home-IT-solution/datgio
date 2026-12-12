import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { RateLimiter } from "../common/rate-limiter.js";
import type { customers } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { hashPassword, hasUsablePassword, normalizePhone, verifyPassword } from "./credentials.js";
import { MembershipService } from "../customers/membership.service.js";
import { ReferralService } from "../customers/referral.service.js";
import { OtpService } from "./otp.service.js";
import { TokensService } from "./tokens.service.js";

/** Thông tin khách trả cho client (không bao giờ kèm chuỗi băm mật khẩu) */
export type CustomerProfile = {
  id: string;
  kind: "customer";
  phone: string;
  fullName: string | null;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  hasPassword: boolean;
};

function toProfile(row: customers): CustomerProfile {
  return {
    id: row.id,
    kind: "customer",
    phone: row.phone,
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth?.toISOString().slice(0, 10) ?? null,
    hasPassword: hasUsablePassword(row.password),
  };
}

const asAuthUser = (row: customers): AuthUser => ({
  id: row.id,
  kind: "customer",
  roles: [],
  partnerId: null,
});

/** Đăng nhập / đăng ký khách (bảng `customers`) */
@Injectable()
export class CustomerAuthService {
  /** Tối đa 5 lần nhập sai mật khẩu / 15 phút cho mỗi số */
  private readonly loginLimit = new RateLimiter(5, 15 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly tokens: TokensService,
    private readonly membership: MembershipService,
    private readonly referral: ReferralService,
  ) {}

  private phoneOrFail(input: string): string {
    const phone = normalizePhone(input);
    if (!phone)
      throw apiError(400, "invalid_phone", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    return phone;
  }

  private findByPhone(phone: string) {
    return this.prisma.customers.findFirst({ where: { phone, deleted_at: null } });
  }

  /**
   * Số đã gắn với tài khoản bị xoá thì không đăng ký lại được (như 365sport): giữ nguyên số điện thoại ở dòng đã xoá để
   * cột duy nhất chặn, và báo khách liên hệ hỗ trợ.
   */
  private async assertNotDeleted(phone: string) {
    const deleted = await this.prisma.customers.count({
      where: { phone, deleted_at: { not: null } },
    });
    if (deleted > 0) {
      throw apiError(
        403,
        "account_deleted",
        "Tài khoản gắn với số điện thoại này đã bị xoá. Vui lòng liên hệ datgio.vn để được hỗ trợ.",
      );
    }
  }

  private assertActive(row: customers) {
    if (row.status !== "active") {
      throw apiError(403, "account_locked", "Tài khoản đang bị khoá. Vui lòng liên hệ datgio.vn.");
    }
  }

  private async session(row: customers) {
    return { user: toProfile(row), ...(await this.tokens.issue("customer", asAuthUser(row))) };
  }

  requestOtp(phoneInput: string) {
    return this.otp.send(this.phoneOrFail(phoneInput));
  }

  /** Mã đúng: số đã có tài khoản → đăng nhập luôn; số mới → mã đăng ký tạm cho bước hoàn tất đăng ký */
  async verifyOtp(phoneInput: string, code: string) {
    const phone = this.phoneOrFail(phoneInput);
    this.otp.verify(phone, code);
    const row = await this.findByPhone(phone);
    if (!row) {
      await this.assertNotDeleted(phone);
      return {
        status: "new" as const,
        registrationToken: await this.tokens.createRegistration(phone),
      };
    }
    this.assertActive(row);
    const updated = await this.prisma.customers.update({
      where: { id: row.id },
      data: { phone_verified_at: new Date(), updated_at: new Date() },
    });
    return { status: "existing" as const, ...(await this.session(updated)) };
  }

  async register(input: {
    registrationToken: string;
    fullName: string;
    dateOfBirth: string;
    password?: string;
    referralCode?: string;
  }) {
    const phone = await this.tokens.readRegistration(input.registrationToken);
    if (await this.findByPhone(phone)) {
      throw apiError(409, "phone_taken", "Số điện thoại này đã có tài khoản. Vui lòng đăng nhập.");
    }
    await this.assertNotDeleted(phone);
    const now = new Date();
    const password = input.password ? await hashPassword(input.password) : null;
    const row = await this.prisma.customers.create({
      data: {
        id: randomUUID(),
        phone,
        full_name: input.fullName,
        date_of_birth: new Date(`${input.dateOfBirth}T00:00:00Z`),
        phone_verified_at: now,
        status: "active",
        password,
        password_updated_at: password ? now : null,
        created_at: now,
        updated_at: now,
      },
    });
    await this.membership.assignWelcomeTier(row.id);
    await this.membership.claimGuestData(row.id, phone);
    await this.referral.applyOnRegister(row.id, input.referralCode);
    return this.session(row);
  }

  async login(phoneInput: string, password: string) {
    const phone = this.phoneOrFail(phoneInput);
    this.loginLimit.consume(phone, "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.");
    let row = await this.findByPhone(phone);
    const check = await verifyPassword(row?.password ?? null, password);
    if (!row || !check.ok) {
      throw apiError(401, "invalid_credentials", "Số điện thoại hoặc mật khẩu chưa đúng.");
    }
    this.assertActive(row);
    this.loginLimit.reset(phone);
    if (check.needsRehash) {
      // Mật khẩu bcrypt cũ của Laravel đúng → lưu lại bằng argon2id
      row = await this.prisma.customers.update({
        where: { id: row.id },
        data: { password: await hashPassword(password), updated_at: new Date() },
      });
    }
    return this.session(row);
  }

  /** Đọc lại tài khoản theo id (làm mới token, /auth/me); đã xoá / bị khoá thì báo lỗi */
  async active(id: string) {
    const row = await this.prisma.customers.findFirst({ where: { id, deleted_at: null } });
    if (!row) throw apiError(401, "account_not_found", "Tài khoản không còn tồn tại.");
    this.assertActive(row);
    return row;
  }

  async refresh(id: string) {
    return this.session(await this.active(id));
  }

  async profile(id: string) {
    return toProfile(await this.active(id));
  }

  /** Cập nhật hồ sơ (tên, ngày sinh) như `ZaloOtpController::update` của 365sport */
  async updateProfile(id: string, input: { fullName?: string; dateOfBirth?: string }) {
    await this.active(id);
    const row = await this.prisma.customers.update({
      where: { id },
      data: {
        ...(input.fullName ? { full_name: input.fullName } : {}),
        ...(input.dateOfBirth ? { date_of_birth: new Date(`${input.dateOfBirth}T00:00:00Z`) } : {}),
        updated_at: new Date(),
      },
    });
    return toProfile(row);
  }

  /**
   * Đổi mật khẩu: phải nhập đúng mật khẩu hiện tại và mật khẩu mới phải khác. Khách đăng ký bằng OTP chưa có mật khẩu thì được
   * đặt lần đầu mà không cần mật khẩu hiện tại (365sport không có lối này nên tài khoản như vậy không đặt được mật khẩu).
   */
  async changePassword(id: string, input: { currentPassword?: string; newPassword: string }) {
    const row = await this.active(id);
    if (hasUsablePassword(row.password)) {
      const check = await verifyPassword(row.password, input.currentPassword ?? "");
      if (!check.ok) throw apiError(422, "wrong_password", "Mật khẩu hiện tại không đúng.");
      if (input.currentPassword === input.newPassword) {
        throw apiError(422, "same_password", "Mật khẩu mới phải khác mật khẩu hiện tại.");
      }
    }
    const now = new Date();
    await this.prisma.customers.update({
      where: { id },
      data: {
        password: await hashPassword(input.newPassword),
        password_updated_at: now,
        updated_at: now,
      },
    });
    return { ok: true as const };
  }

  /** Khách tự vô hiệu hoá tài khoản: không đăng nhập được nữa, admin mở lại được */
  async deactivate(id: string) {
    await this.active(id);
    await this.prisma.customers.update({
      where: { id },
      data: { status: "inactive", updated_at: new Date() },
    });
    return { ok: true as const };
  }

  /**
   * Khách tự xoá tài khoản (xoá mềm). Số điện thoại được giữ nguyên ở dòng đã xoá nên số đó không đăng ký lại được (như
   * 365sport, khách phải liên hệ hỗ trợ); các đơn đã đặt vẫn giữ `buyer_phone`.
   */
  async deleteAccount(id: string) {
    await this.active(id);
    const now = new Date();
    await this.prisma.customers.update({
      where: { id },
      data: {
        deleted_at: now,
        updated_at: now,
      },
    });
    return { ok: true as const };
  }
}
