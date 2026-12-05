import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { RateLimiter } from "../common/rate-limiter.js";
import type { Env } from "../config/env.js";
import type { users } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { hashPassword, normalizePhone, verifyPassword } from "./credentials.js";
import { TokensService } from "./tokens.service.js";

/** `model_type` của users trong các bảng Spatie (giữ nguyên tên lớp của Laravel) */
const USER_MODEL_TYPE = "App\\Models\\User";

export type StaffProfile = {
  id: string;
  kind: "admin" | "partner" | "staff";
  fullName: string | null;
  email: string | null;
  phone: string | null;
  partnerId: string | null;
  roles: string[];
};

/** Đăng nhập admin / đối tác / nhân viên (bảng `users` + role Spatie) */
@Injectable()
export class StaffAuthService {
  /** Tối đa 5 lần nhập sai / 15 phút cho mỗi tên đăng nhập */
  private readonly loginLimit = new RateLimiter(5, 15 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private async rolesOf(userId: string): Promise<string[]> {
    const links = await this.prisma.model_has_roles.findMany({
      where: { model_id: userId, model_type: USER_MODEL_TYPE },
      select: { roles: { select: { name: true } } },
    });
    return links.map((link) => link.roles.name);
  }

  private async toProfile(row: users): Promise<StaffProfile> {
    const roles = await this.rolesOf(row.id);
    const adminRoles = this.config.get("ADMIN_ROLES", { infer: true });
    // Vai trò toàn quyền, hoặc vai trò tuỳ chỉnh đã được gán quyền (nhân viên không thuộc đối tác), vào khu admin
    const scoped =
      !row.partner_id &&
      roles.length > 0 &&
      (await this.prisma.role_has_permissions.count({
        where: { roles: { name: { in: roles } } },
      })) > 0;
    const kind =
      roles.some((role) => adminRoles.includes(role)) || scoped
        ? "admin"
        : row.partner_id
          ? "partner"
          : "staff";
    return {
      id: row.id,
      kind,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      partnerId: row.partner_id,
      roles,
    };
  }

  private async session(row: users) {
    const user = await this.toProfile(row);
    const authUser: AuthUser = {
      id: user.id,
      kind: user.kind,
      roles: user.roles,
      partnerId: user.partnerId,
    };
    return { user, ...(await this.tokens.issue("staff", authUser)) };
  }

  /** `login` là email hoặc số điện thoại */
  async login(login: string, password: string) {
    const key = login.trim().toLowerCase();
    this.loginLimit.consume(key, "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.");
    const phone = normalizePhone(key);
    let row = await this.prisma.users.findFirst({
      where: { deleted_at: null, OR: phone ? [{ phone }, { email: key }] : [{ email: key }] },
    });
    const check = await verifyPassword(row?.password ?? null, password);
    if (!row || !check.ok) {
      throw apiError(401, "invalid_credentials", "Tài khoản hoặc mật khẩu chưa đúng.");
    }
    if (row.suspended_at) {
      throw apiError(
        403,
        "account_suspended",
        "Tài khoản đang bị tạm ngưng. Vui lòng liên hệ quản trị.",
      );
    }
    if (row.two_factor_confirmed_at) {
      throw apiError(
        403,
        "two_factor_required",
        "Tài khoản đang bật xác thực 2 lớp, website mới chưa hỗ trợ. Vui lòng liên hệ quản trị.",
      );
    }
    this.loginLimit.reset(key);
    if (check.needsRehash) {
      // Mật khẩu bcrypt cũ của Laravel đúng → lưu lại bằng argon2id
      row = await this.prisma.users.update({
        where: { id: row.id },
        data: { password: await hashPassword(password), updated_at: new Date() },
      });
    }
    return this.session(row);
  }

  private async active(id: string) {
    const row = await this.prisma.users.findFirst({ where: { id, deleted_at: null } });
    if (!row || row.suspended_at) {
      throw apiError(401, "account_not_found", "Tài khoản không còn tồn tại hoặc đã bị tạm ngưng.");
    }
    return row;
  }

  /** Cấp token mới với role hiện tại (đổi role / bị xoá có hiệu lực ở lần làm mới kế tiếp) */
  async refresh(id: string) {
    return this.session(await this.active(id));
  }

  async profile(id: string) {
    return this.toProfile(await this.active(id));
  }
}
