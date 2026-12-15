import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import {
  isPartnerRole,
  PARTNER_MODULES,
  permissionName,
  ACTIONS,
  requiredPermission,
} from "./permissions.js";
import { PermissionsService } from "./permissions.service.js";

/**
 * Kiểm tra quyền theo vai trò cho mọi request `/admin/...` của tài khoản admin (sau JwtAuthGuard và KindsGuard). Đường dẫn
 * `/admin/me/...` dành cho mọi admin; đường dẫn không thuộc mô-đun nào chỉ vai trò toàn quyền được vào. Gắn toàn cục.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly permissions: PermissionsService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const user = request.user;
    const path = request.path;
    // Nhân viên đối tác (tài khoản đối tác có vai trò): chỉ dùng các mô-đun vai trò cho phép và cổng đặt sân của đối tác
    if (user?.kind === "partner" && user.roles.some(isPartnerRole)) {
      return this.partnerStaff(user, path, request.method);
    }
    if (!user || user.kind !== "admin" || !path.startsWith("/admin/")) return true;
    if (path.split("/")[2] === "me") return true;
    const grants = await this.permissions.of(user);
    if (grants.full) return true;
    const needed = requiredPermission(path, request.method);
    if (needed && grants.permissions.includes(needed)) return true;
    throw apiError(403, "forbidden", "Vai trò của bạn không có quyền thực hiện thao tác này.");
  }

  private async partnerStaff(user: AuthUser, path: string, method: string) {
    if (path.startsWith("/partner/")) {
      // Cổng đặt sân (xem, nhận và trả sân) cho nhân viên; sửa sân, gói dịch vụ, thanh toán, đối soát chỉ chủ đối tác
      const portal = path.startsWith("/partner/portal/");
      const verb = method.toUpperCase();
      if (portal && verb !== "PATCH") {
        const { permissions } = await this.permissions.of(user);
        const needed = permissionName(verb === "GET" ? "view_any" : "create", "partner_portal");
        if (permissions.includes(needed)) return true;
        throw apiError(403, "forbidden", "Vai trò của bạn không có quyền thực hiện thao tác này.");
      }
      throw apiError(403, "forbidden", "Chỉ chủ đối tác mới thực hiện được thao tác này.");
    }
    if (!path.startsWith("/admin/") || path.split("/")[2] === "me") return true;
    const allowed = new Set(
      PARTNER_MODULES.flatMap((module) =>
        ACTIONS.map((action) => permissionName(action.key, module)),
      ),
    );
    const { permissions } = await this.permissions.of(user);
    const needed = requiredPermission(path, method);
    if (needed && allowed.has(needed) && permissions.includes(needed)) return true;
    throw apiError(403, "forbidden", "Vai trò của bạn không có quyền thực hiện thao tác này.");
  }
}
