import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AuthUser } from "../common/access.js";
import type { Env } from "../config/env.js";
import { expandLegacyPermission } from "./permissions.js";
import { PrismaService } from "../prisma/prisma.service.js";

export type Grants = { full: boolean; permissions: string[] };

const TTL_MS = 30_000;

/**
 * Quyền của một tài khoản quản trị: vai trò trong ADMIN_ROLES có toàn quyền; vai trò khác chỉ có các quyền đã gán
 * (bảng `role_has_permissions`). Kết quả nhớ 30 giây để mỗi request không phải hỏi database.
 */
@Injectable()
export class PermissionsService {
  private readonly cache = new Map<string, { at: number; grants: Grants }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  isFullRole(role: string) {
    return this.config.get("ADMIN_ROLES", { infer: true }).includes(role);
  }

  /** Xoá bộ nhớ đệm sau khi sửa vai trò hoặc gán vai trò, để có hiệu lực ngay */
  clear() {
    this.cache.clear();
  }

  async of(user: Pick<AuthUser, "id" | "roles">): Promise<Grants> {
    const hit = this.cache.get(user.id);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.grants;
    const full = user.roles.some((role) => this.isFullRole(role));
    const rows = full
      ? []
      : await this.prisma.role_has_permissions.findMany({
          where: { roles: { name: { in: user.roles } } },
          select: { permissions: { select: { name: true } } },
        });
    const grants: Grants = {
      full,
      permissions: [
        ...new Set(rows.flatMap((row) => expandLegacyPermission(row.permissions.name))),
      ],
    };
    this.cache.set(user.id, { at: Date.now(), grants });
    return grants;
  }
}
