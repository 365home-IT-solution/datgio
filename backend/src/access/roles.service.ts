import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ACTIONS, ALL_PERMISSIONS, MODULES } from "./permissions.js";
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
  permissions: z
    .array(z.enum(ALL_PERMISSIONS as [string, ...string[]]))
    .max(ALL_PERMISSIONS.length),
});
export type RoleInput = z.infer<typeof roleBody>;

export const userRolesBody = z.object({
  roles: z.array(z.string().trim().min(1).max(255)).max(20),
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
  ) {}

  /** Danh mục quyền để dựng bảng tick quyền */
  catalog() {
    return {
      actions: ACTIONS.map(({ key, label }) => ({ key, label })),
      modules: MODULES.map(({ key, label }) => ({ key, label })),
    };
  }

  async me(user: AuthUser) {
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
      permissions: row.role_has_permissions.map((link) => link.permissions.name).sort(),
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
      select: { id: true, full_name: true, email: true, phone: true },
    });
    const links = await this.prisma.model_has_roles.findMany({
      where: { model_type: USER_MODEL_TYPE, model_id: { in: rows.map((row) => row.id) } },
      select: { model_id: true, roles: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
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
}
