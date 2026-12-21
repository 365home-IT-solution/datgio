import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.js";
import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { hashPassword, normalizePhone } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  ACTIONS,
  ALL_PERMISSIONS,
  expandLegacyPermission,
  isPartnerRole,
  MODULES,
  PARTNER_MODULES,
  PARTNER_OWNER_MODULES,
  partnerRolePrefix,
  permissionName,
  stripPartnerRole,
} from "./permissions.js";
import { CourtScopeService } from "./court-scope.service.js";
import { PermissionsService } from "./permissions.service.js";

const USER_MODEL_TYPE = "App\\Models\\User";
const GUARD = "web";

export const roleBody = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9_-]{1,49}$/,
      "Tên vai trò gồm 2 đến 50 ký tự chữ thường, số, gạch ngang hoặc gạch dưới.",
    ),
  // Nhận cả mã quyền nhóm cũ (quy đổi sang quyền từng màn hình) để vai trò và tập lệnh cũ vẫn lưu được
  permissions: z
    .array(z.string().max(100))
    .max(ALL_PERMISSIONS.length * 2)
    .transform((names) => [...new Set(names.flatMap((name) => expandLegacyPermission(name)))])
    .pipe(z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]]))),
});
export type RoleInput = z.infer<typeof roleBody>;

export const userRolesBody = z.object({
  roles: z.array(z.string().trim().min(1).max(255)).max(20),
});

const staffFields = {
  fullName: z.string().trim().min(2, "Nhập họ tên.").max(255),
  email: z.string().trim().toLowerCase().email("Email chưa đúng.").max(255),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((value) => value || null),
};
/** Hồ sơ nhân viên (bảng `employees`, như form nhân viên của 365sport): mã, ngày vào làm, giới tính, địa chỉ */
const profileFields = {
  employeeCode: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((value) => value || null),
  hireDate: z
    .union([z.iso.date("Ngày vào làm chưa đúng."), z.literal("")])
    .optional()
    .transform((value) => value || null),
  gender: z
    .enum(["male", "female", "other", ""])
    .optional()
    .transform((value) => value || null),
  address: z
    .string()
    .trim()
    .max(255)
    .optional()
    .transform((value) => value || null),
};
const password = z.string().min(8, "Mật khẩu từ 8 ký tự.").max(100);
export const staffCreateBody = z.object({
  ...staffFields,
  ...profileFields,
  password,
  roles: z.array(z.string().trim().min(1).max(255)).max(20).default([]),
});
export const staffUpdateBody = z.object({
  ...staffFields,
  ...profileFields,
  password: password.optional().or(z.literal("").transform(() => undefined)),
});

/**
 * Vai trò và quyền (như Shield của 365sport): admin tạo vai trò, tick quyền theo mô-đun, rồi gán vai trò cho nhân viên.
 * Vai trò toàn quyền (ADMIN_ROLES) chỉ người toàn quyền mới sửa hoặc gán được.
 */
@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    readonly scopes: CourtScopeService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Mã đối tác khi người gọi là tài khoản đối tác (chủ hoặc nhân viên), null với admin */
  private tenant(actor: AuthUser): string | null {
    return actor.kind === "partner" ? (actor.partnerId ?? "none") : null;
  }

  /** Chỉ chủ đối tác (chưa có vai trò nào) được quản vai trò và nhân viên */
  private assertOwner(actor: AuthUser) {
    if (actor.kind === "partner" && actor.roles.some(isPartnerRole)) {
      throw apiError(403, "forbidden", "Chỉ chủ đối tác mới quản lý vai trò và nhân viên.");
    }
  }

  /** Tên đầy đủ (có tiền tố đối tác) của một vai trò người dùng nhập */
  private fullName(actor: AuthUser, name: string) {
    const partnerId = this.tenant(actor);
    return partnerId === null ? name : `${partnerRolePrefix(partnerId)}${name}`;
  }

  /** Vai trò có thuộc phạm vi quản lý của người gọi không (admin: vai trò admin; đối tác: vai trò của chính đối tác) */
  private inTenant(actor: AuthUser, name: string) {
    const partnerId = this.tenant(actor);
    return partnerId === null
      ? !isPartnerRole(name)
      : name.startsWith(partnerRolePrefix(partnerId));
  }

  /** Vai trò của đối tác chỉ được tick các mô-đun đối tác dùng, không có vai trò, nhân viên (chống tự nâng quyền) */
  private assertPartnerPermissions(permissions: string[]) {
    const allowed = new Set(
      PARTNER_MODULES.flatMap((module) =>
        ACTIONS.map((action) => permissionName(action.key, module)),
      ),
    );
    if (permissions.some((name) => !allowed.has(name))) {
      throw apiError(
        400,
        "permission_not_allowed",
        "Có quyền không áp dụng cho nhân viên đối tác.",
      );
    }
  }

  /** Danh mục quyền để dựng bảng tick quyền */
  catalog(actor?: AuthUser) {
    // Kèo ghép (Tìm bạn chơi) đang tắt thì không hiện dòng quyền của nó (bật lại cùng FEATURE_OPEN_MATCH)
    const visible = this.config.get("FEATURE_OPEN_MATCH", { infer: true })
      ? MODULES
      : MODULES.filter((module) => module.key !== "open_matches");
    const modules =
      actor?.kind === "partner"
        ? visible.filter((module) => PARTNER_MODULES.includes(module.key))
        : visible;
    return {
      actions: ACTIONS.map(({ key, label }) => ({ key, label })),
      modules: modules.map(({ key, label }) => ({ key, label })),
    };
  }

  async me(user: AuthUser) {
    if (user.kind === "partner") {
      const everyAction = (modules: string[]) =>
        modules.flatMap((module) => ACTIONS.map((action) => permissionName(action.key, module)));
      // Chủ đối tác: mọi mô-đun đối tác kèm vai trò và nhân viên; nhân viên: phần vai trò cho phép
      if (!user.roles.some(isPartnerRole)) {
        return {
          full: false,
          permissions: everyAction([...PARTNER_MODULES, ...PARTNER_OWNER_MODULES]),
        };
      }
      const grants = await this.permissions.of(user);
      const allowed = new Set(everyAction(PARTNER_MODULES));
      return {
        full: false,
        permissions: grants.permissions.filter((name) => allowed.has(name)),
      };
    }
    const grants = await this.permissions.of(user);
    return { full: grants.full, permissions: grants.permissions };
  }

  async list(actor?: AuthUser) {
    const partnerId = actor ? this.tenant(actor) : null;
    const rows = await this.prisma.roles.findMany({
      where: {
        guard_name: GUARD,
        ...(partnerId === null
          ? { NOT: { name: { startsWith: "p:" } } }
          : { name: { startsWith: partnerRolePrefix(partnerId) } }),
      },
      orderBy: { name: "asc" },
      include: {
        role_has_permissions: { select: { permissions: { select: { name: true } } } },
        _count: { select: { model_has_roles: true } },
      },
    });
    return rows.map((row) => ({
      id: Number(row.id),
      name: stripPartnerRole(row.name),
      full: this.permissions.isFullRole(row.name),
      users: row._count.model_has_roles,
      permissions: [
        ...new Set(
          row.role_has_permissions.flatMap((link) => expandLegacyPermission(link.permissions.name)),
        ),
      ].sort(),
    }));
  }

  private async get(id: number, actor: AuthUser) {
    const row = await this.prisma.roles.findUnique({ where: { id: BigInt(id) } });
    if (!row || !this.inTenant(actor, row.name))
      throw apiError(404, "role_not_found", "Không tìm thấy vai trò.");
    return row;
  }

  private denyFull(grantsFull: boolean, name: string) {
    if (this.permissions.isFullRole(name) && !grantsFull) {
      throw apiError(403, "full_role_protected", "Chỉ người toàn quyền mới sửa vai trò này.");
    }
  }

  private async write(id: bigint, permissions: string[]) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.role_has_permissions.deleteMany({ where: { role_id: id } });
      for (const name of permissions) {
        const permission = await tx.permissions.upsert({
          where: { name_guard_name: { name, guard_name: GUARD } },
          update: {},
          create: { name, guard_name: GUARD, created_at: now, updated_at: now },
        });
        await tx.role_has_permissions.create({
          data: { role_id: id, permission_id: permission.id },
        });
      }
    });
    this.permissions.clear();
  }

  private async one(id: number, actor: AuthUser) {
    const role = (await this.list(actor)).find((item) => item.id === id);
    if (!role) throw apiError(404, "role_not_found", "Không tìm thấy vai trò.");
    return role;
  }

  private async nameTaken(name: string) {
    return Boolean(await this.prisma.roles.findFirst({ where: { name, guard_name: GUARD } }));
  }

  async create(user: AuthUser, input: RoleInput) {
    this.assertOwner(user);
    const name = this.fullName(user, input.name);
    if (this.tenant(user) !== null) this.assertPartnerPermissions(input.permissions);
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, name);
    if (await this.nameTaken(name)) {
      throw apiError(409, "role_exists", "Tên vai trò này đã có.");
    }
    const now = new Date();
    const role = await this.prisma.roles.create({
      data: {
        name,
        guard_name: GUARD,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    await this.write(role.id, input.permissions);
    return this.one(Number(role.id), user);
  }

  async update(user: AuthUser, id: number, input: RoleInput) {
    this.assertOwner(user);
    const role = await this.get(id, user);
    const name = this.fullName(user, input.name);
    if (this.tenant(user) !== null) this.assertPartnerPermissions(input.permissions);
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, role.name);
    this.denyFull(grants.full, name);
    if (name !== role.name) {
      if (await this.nameTaken(name)) {
        throw apiError(409, "role_exists", "Tên vai trò này đã có.");
      }
      await this.prisma.roles.update({
        where: { id: role.id },
        data: { name, updated_at: new Date() },
      });
    }
    await this.write(role.id, input.permissions);
    return this.one(id, user);
  }

  async remove(user: AuthUser, id: number) {
    this.assertOwner(user);
    const role = await this.get(id, user);
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, role.name);
    await this.prisma.roles.delete({ where: { id: role.id } });
    this.permissions.clear();
    return { id };
  }

  /** Tài khoản nhân viên (không thuộc đối tác) kèm vai trò, để gán quyền */
  async staff(actor?: AuthUser) {
    const partnerId = actor ? this.tenant(actor) : null;
    const found = await this.prisma.users.findMany({
      where: { deleted_at: null, partner_id: partnerId === null ? null : partnerId },
      orderBy: { full_name: "asc" },
      take: 500,
      select: { id: true, full_name: true, email: true, phone: true, suspended_at: true },
    });
    const allLinks = await this.prisma.model_has_roles.findMany({
      where: { model_type: USER_MODEL_TYPE, model_id: { in: found.map((row) => row.id) } },
      select: { model_id: true, roles: { select: { name: true } } },
    });
    // Với đối tác: chỉ nhân viên (có vai trò của đối tác), chủ đối tác không nằm trong danh sách
    const staffIds = new Set(
      allLinks.filter((link) => isPartnerRole(link.roles.name)).map((link) => link.model_id),
    );
    const rows = partnerId === null ? found : found.filter((row) => staffIds.has(row.id));
    const links = allLinks.filter((link) => partnerId === null || isPartnerRole(link.roles.name));
    const scoped = await this.scopes.summaries(rows.map((row) => row.id));
    const profiles = await this.prisma.employees.findMany({
      where: { user_id: { in: rows.map((row) => row.id) } },
      select: { user_id: true, employee_code: true, hire_date: true, gender: true, address: true },
    });
    return rows.map((row) => ({
      id: row.id,
      profile: (() => {
        const found = profiles.find((profile) => profile.user_id === row.id);
        return {
          employeeCode: found?.employee_code ?? null,
          hireDate: found?.hire_date?.toISOString().slice(0, 10) ?? null,
          gender: found?.gender ?? null,
          address: found?.address ?? null,
        };
      })(),
      courtCount: scoped.get(row.id)?.courtCount ?? 0,
      onlyOwnBookings: scoped.get(row.id)?.onlyOwnBookings ?? false,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      suspended: row.suspended_at !== null,
      roles: links
        .filter((link) => link.model_id === row.id)
        .map((link) => stripPartnerRole(link.roles.name))
        .sort(),
    }));
  }

  /** Nhân viên của đối tác đang đăng nhập (không phải chủ), 404 nếu không thuộc đối tác đó */
  private async partnerStaffRow(actor: AuthUser, userId: string, mustBeStaff = true) {
    const user = await this.prisma.users.findFirst({
      where: { id: userId, deleted_at: null, partner_id: this.tenant(actor) },
      select: { id: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    if (mustBeStaff) {
      const roles = await this.prisma.model_has_roles.findMany({
        where: { model_type: USER_MODEL_TYPE, model_id: userId },
        select: { roles: { select: { name: true } } },
      });
      if (!roles.some((link) => isPartnerRole(link.roles.name))) {
        throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
      }
    }
  }

  async setUserRoles(actor: AuthUser, userId: string, names: string[]) {
    if (userId === actor.id) {
      throw apiError(409, "own_roles", "Không tự đổi vai trò của chính mình.");
    }
    const partnerId = this.tenant(actor);
    if (partnerId !== null) {
      this.assertOwner(actor);
      // Không bỏ trống vai trò: tài khoản không vai trò sẽ trở thành chủ đối tác
      if (names.length === 0) {
        throw apiError(400, "role_required", "Nhân viên phải có ít nhất một vai trò.");
      }
      // Tài khoản vừa tạo chưa có vai trò nên không kiểm tra là nhân viên ở đây
      await this.partnerStaffRow(actor, userId, false);
    } else {
      const user = await this.prisma.users.findFirst({
        where: { id: userId, deleted_at: null, partner_id: null },
        select: { id: true },
      });
      if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    }
    const unique = [...new Set(names.map((name) => this.fullName(actor, name)))];
    const roles = await this.prisma.roles.findMany({
      where: { name: { in: unique }, guard_name: GUARD },
    });
    if (roles.length !== unique.length || !roles.every((role) => this.inTenant(actor, role.name))) {
      throw apiError(400, "role_not_found", "Có vai trò không tồn tại.");
    }
    const grants = await this.permissions.of(actor);
    const current = (
      await this.prisma.model_has_roles.findMany({
        where: { model_type: USER_MODEL_TYPE, model_id: userId },
        select: { roles: { select: { name: true } } },
      })
    ).map((link) => link.roles.name);
    // Thêm hoặc bớt vai trò toàn quyền chỉ người toàn quyền làm được
    const touched = [
      ...unique.filter((name) => !current.includes(name)),
      ...current.filter((name) => !unique.includes(name)),
    ];
    touched.forEach((name) => this.denyFull(grants.full, name));
    await this.prisma.$transaction([
      this.prisma.model_has_roles.deleteMany({
        where: { model_type: USER_MODEL_TYPE, model_id: userId },
      }),
      this.prisma.model_has_roles.createMany({
        data: roles.map((role) => ({
          role_id: role.id,
          model_type: USER_MODEL_TYPE,
          model_id: userId,
        })),
      }),
    ]);
    this.permissions.clear();
    return (await this.staff(actor)).find((item) => item.id === userId);
  }

  /** Email và số điện thoại không trùng tài khoản khác (kể cả tài khoản đã xoá, vì ràng buộc duy nhất áp dụng cho mọi dòng) */
  private async checkContact(email: string, rawPhone: string | null, exceptId?: string) {
    let phone: string | null = null;
    if (rawPhone) {
      phone = normalizePhone(rawPhone);
      if (!phone)
        throw apiError(400, "invalid_phone", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    }
    const clash = await this.prisma.users.findFirst({
      where: {
        ...(exceptId && { id: { not: exceptId } }),
        OR: [{ email }, ...(phone ? [{ phone }] : [])],
      },
      select: { email: true },
    });
    if (clash) {
      throw apiError(
        409,
        "contact_taken",
        clash.email === email ? "Email này đã có tài khoản." : "Số điện thoại này đã có tài khoản.",
      );
    }
    return phone;
  }

  /** Ghi hồ sơ nhân viên (`employees`, nối bằng `user_id`); tên, SĐT, email lấy từ tài khoản */
  private async saveProfile(
    actorId: string | null,
    userId: string,
    input: {
      fullName: string;
      email: string;
      phone: string | null;
      employeeCode: string | null;
      hireDate: string | null;
      gender: string | null;
      address: string | null;
    },
  ) {
    const phone = input.phone ? normalizePhone(input.phone) : null;
    const hasProfile = Boolean(
      input.employeeCode || input.hireDate || input.gender || input.address,
    );
    const existing = await this.prisma.employees.findFirst({
      where: { user_id: userId },
      select: { id: true },
    });
    if (!existing && !hasProfile) return;
    const data = {
      name: input.fullName,
      email: input.email,
      phone,
      employee_code: input.employeeCode,
      hire_date: input.hireDate ? new Date(`${input.hireDate}T00:00:00Z`) : null,
      gender: input.gender,
      address: input.address,
      updated_at: new Date(),
    };
    try {
      if (existing) {
        await this.prisma.employees.update({ where: { id: existing.id }, data });
      } else {
        await this.prisma.employees.create({
          data: { ...data, user_id: userId, created_by: actorId, created_at: new Date() },
        });
      }
    } catch {
      throw apiError(
        409,
        "employee_conflict",
        "Email hoặc số điện thoại này đã có ở một hồ sơ nhân sự khác.",
      );
    }
  }

  /** Tạo tài khoản nhân viên (không thuộc đối tác) kèm vai trò ban đầu */
  async createStaff(actor: AuthUser, input: z.infer<typeof staffCreateBody>) {
    const partnerId = this.tenant(actor);
    if (partnerId !== null) {
      this.assertOwner(actor);
      if (input.roles.length === 0) {
        throw apiError(400, "role_required", "Chọn ít nhất một vai trò cho nhân viên.");
      }
      // Kiểm tra vai trò trước khi tạo tài khoản để không để lại tài khoản không vai trò (sẽ thành chủ)
      const wanted = [...new Set(input.roles.map((name) => this.fullName(actor, name)))];
      const found = await this.prisma.roles.count({
        where: { name: { in: wanted }, guard_name: GUARD },
      });
      if (found !== wanted.length)
        throw apiError(400, "role_not_found", "Có vai trò không tồn tại.");
    }
    const phone = await this.checkContact(input.email, input.phone);
    const id = randomUUID();
    const now = new Date();
    await this.prisma.users.create({
      data: {
        id,
        full_name: input.fullName,
        email: input.email,
        phone,
        password: await hashPassword(input.password),
        ...(partnerId !== null && { partner_id: partnerId }),
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      },
    });
    await this.saveProfile(actor.id, id, input);
    if (input.roles.length > 0) return this.setUserRoles(actor, id, input.roles);
    return (await this.staff(actor)).find((item) => item.id === id);
  }

  /** Sửa họ tên, email, số điện thoại; có mật khẩu mới thì đặt lại mật khẩu */
  async updateStaff(actor: AuthUser, userId: string, input: z.infer<typeof staffUpdateBody>) {
    if (this.tenant(actor) !== null) {
      this.assertOwner(actor);
      await this.partnerStaffRow(actor, userId);
    } else {
      const user = await this.prisma.users.findFirst({
        where: { id: userId, deleted_at: null, partner_id: null },
        select: { id: true },
      });
      if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    }
    const phone = await this.checkContact(input.email, input.phone, userId);
    await this.prisma.users.update({
      where: { id: userId },
      data: {
        full_name: input.fullName,
        email: input.email,
        phone,
        ...(input.password && { password: await hashPassword(input.password) }),
        updated_at: new Date(),
      },
    });
    await this.saveProfile(null, userId, input);
    return (await this.staff(actor)).find((item) => item.id === userId);
  }

  private async staffTarget(actor: AuthUser, userId: string) {
    if (userId === actor.id)
      throw apiError(409, "own_account", "Không thao tác trên chính tài khoản của mình.");
    if (this.tenant(actor) !== null) {
      this.assertOwner(actor);
      await this.partnerStaffRow(actor, userId);
    } else {
      const user = await this.prisma.users.findFirst({
        where: { id: userId, deleted_at: null, partner_id: null },
        select: { id: true },
      });
      if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    }
    const grants = await this.permissions.of(actor);
    const links = await this.prisma.model_has_roles.findMany({
      where: { model_type: USER_MODEL_TYPE, model_id: userId },
      select: { roles: { select: { name: true } } },
    });
    // Tài khoản có vai trò toàn quyền chỉ người toàn quyền mới ngưng hoặc xoá được
    links.forEach((link) => this.denyFull(grants.full, link.roles.name));
  }

  /** Tạm ngưng hoặc mở lại tài khoản: tạm ngưng thì không đăng nhập và không làm mới phiên được */
  async setSuspended(actor: AuthUser, userId: string, suspended: boolean) {
    await this.staffTarget(actor, userId);
    await this.prisma.users.update({
      where: { id: userId },
      data: { suspended_at: suspended ? new Date() : null, updated_at: new Date() },
    });
    return (await this.staff(actor)).find((item) => item.id === userId);
  }

  /**
   * Xoá mềm tài khoản nhân viên (giữ dòng để lịch sử thao tác còn tham chiếu), gỡ hết vai trò và giải phóng email,
   * số điện thoại để dùng lại cho tài khoản khác (như xoá đối tác); tên vẫn giữ để đọc lịch sử.
   */
  async removeStaff(actor: AuthUser, userId: string) {
    await this.staffTarget(actor, userId);
    await this.prisma.$transaction([
      this.prisma.model_has_roles.deleteMany({
        where: { model_type: USER_MODEL_TYPE, model_id: userId },
      }),
      this.prisma.users.update({
        where: { id: userId },
        data: { deleted_at: new Date(), email: null, phone: null, updated_at: new Date() },
      }),
    ]);
    this.permissions.clear();
    return { id: userId };
  }
}
