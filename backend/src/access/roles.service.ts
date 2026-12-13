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
  MODULES,
  PARTNER_MODULES,
  permissionName,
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
  ) {}

  /** Danh mục quyền để dựng bảng tick quyền */
  catalog() {
    return {
      actions: ACTIONS.map(({ key, label }) => ({ key, label })),
      modules: MODULES.map(({ key, label }) => ({ key, label })),
    };
  }

  async me(user: AuthUser) {
    // Đối tác chủ sân: toàn quyền trên các mô-đun đối tác được dùng (gói dịch vụ và phạm vi sân do backend chặn)
    if (user.kind === "partner") {
      return {
        full: false,
        permissions: PARTNER_MODULES.flatMap((module) =>
          ACTIONS.map((action) => permissionName(action.key, module)),
        ),
      };
    }
    const grants = await this.permissions.of(user);
    return { full: grants.full, permissions: grants.permissions };
  }

  async list() {
    const rows = await this.prisma.roles.findMany({
      where: { guard_name: GUARD },
      orderBy: { name: "asc" },
      include: {
        role_has_permissions: { select: { permissions: { select: { name: true } } } },
        _count: { select: { model_has_roles: true } },
      },
    });
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      full: this.permissions.isFullRole(row.name),
      users: row._count.model_has_roles,
      permissions: [
        ...new Set(
          row.role_has_permissions.flatMap((link) => expandLegacyPermission(link.permissions.name)),
        ),
      ].sort(),
    }));
  }

  private async get(id: number) {
    const row = await this.prisma.roles.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "role_not_found", "Không tìm thấy vai trò.");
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

  private async one(id: number) {
    const role = (await this.list()).find((item) => item.id === id);
    if (!role) throw apiError(404, "role_not_found", "Không tìm thấy vai trò.");
    return role;
  }

  private async nameTaken(name: string) {
    return Boolean(await this.prisma.roles.findFirst({ where: { name, guard_name: GUARD } }));
  }

  async create(user: AuthUser, input: RoleInput) {
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, input.name);
    if (await this.nameTaken(input.name)) {
      throw apiError(409, "role_exists", "Tên vai trò này đã có.");
    }
    const now = new Date();
    const role = await this.prisma.roles.create({
      data: {
        name: input.name,
        guard_name: GUARD,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      },
    });
    await this.write(role.id, input.permissions);
    return this.one(Number(role.id));
  }

  async update(user: AuthUser, id: number, input: RoleInput) {
    const role = await this.get(id);
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, role.name);
    this.denyFull(grants.full, input.name);
    if (input.name !== role.name) {
      if (await this.nameTaken(input.name)) {
        throw apiError(409, "role_exists", "Tên vai trò này đã có.");
      }
      await this.prisma.roles.update({
        where: { id: role.id },
        data: { name: input.name, updated_at: new Date() },
      });
    }
    await this.write(role.id, input.permissions);
    return this.one(id);
  }

  async remove(user: AuthUser, id: number) {
    const role = await this.get(id);
    const grants = await this.permissions.of(user);
    this.denyFull(grants.full, role.name);
    await this.prisma.roles.delete({ where: { id: role.id } });
    this.permissions.clear();
    return { id };
  }

  /** Tài khoản nhân viên (không thuộc đối tác) kèm vai trò, để gán quyền */
  async staff() {
    const rows = await this.prisma.users.findMany({
      where: { deleted_at: null, partner_id: null },
      orderBy: { full_name: "asc" },
      take: 500,
      select: { id: true, full_name: true, email: true, phone: true, suspended_at: true },
    });
    const links = await this.prisma.model_has_roles.findMany({
      where: { model_type: USER_MODEL_TYPE, model_id: { in: rows.map((row) => row.id) } },
      select: { model_id: true, roles: { select: { name: true } } },
    });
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
        .map((link) => link.roles.name)
        .sort(),
    }));
  }

  async setUserRoles(actor: AuthUser, userId: string, names: string[]) {
    if (userId === actor.id) {
      throw apiError(409, "own_roles", "Không tự đổi vai trò của chính mình.");
    }
    const user = await this.prisma.users.findFirst({
      where: { id: userId, deleted_at: null, partner_id: null },
      select: { id: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    const unique = [...new Set(names)];
    const roles = await this.prisma.roles.findMany({
      where: { name: { in: unique }, guard_name: GUARD },
    });
    if (roles.length !== unique.length) {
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
    return (await this.staff()).find((item) => item.id === userId);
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
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      },
    });
    await this.saveProfile(actor.id, id, input);
    if (input.roles.length > 0) return this.setUserRoles(actor, id, input.roles);
    return (await this.staff()).find((item) => item.id === id);
  }

  /** Sửa họ tên, email, số điện thoại; có mật khẩu mới thì đặt lại mật khẩu */
  async updateStaff(userId: string, input: z.infer<typeof staffUpdateBody>) {
    const user = await this.prisma.users.findFirst({
      where: { id: userId, deleted_at: null, partner_id: null },
      select: { id: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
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
    return (await this.staff()).find((item) => item.id === userId);
  }

  private async staffTarget(actor: AuthUser, userId: string) {
    if (userId === actor.id)
      throw apiError(409, "own_account", "Không thao tác trên chính tài khoản của mình.");
    const user = await this.prisma.users.findFirst({
      where: { id: userId, deleted_at: null, partner_id: null },
      select: { id: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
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
    return (await this.staff()).find((item) => item.id === userId);
  }

  /** Xoá mềm tài khoản nhân viên (giữ dòng để lịch sử thao tác còn tham chiếu), gỡ hết vai trò */
  async removeStaff(actor: AuthUser, userId: string) {
    await this.staffTarget(actor, userId);
    await this.prisma.$transaction([
      this.prisma.model_has_roles.deleteMany({
        where: { model_type: USER_MODEL_TYPE, model_id: userId },
      }),
      this.prisma.users.update({
        where: { id: userId },
        data: { deleted_at: new Date(), updated_at: new Date() },
      }),
    ]);
    this.permissions.clear();
    return { id: userId };
  }
}
