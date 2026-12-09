import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { requiredPermission } from "./permissions.js";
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
    if (!user || user.kind !== "admin" || !path.startsWith("/admin/")) return true;
    if (path.split("/")[2] === "me") return true;
    const grants = await this.permissions.of(user);
    if (grants.full) return true;
    const needed = requiredPermission(path, request.method);
    if (needed && grants.permissions.includes(needed)) return true;
    throw apiError(403, "forbidden", "Vai trò của bạn không có quyền thực hiện thao tác này.");
  }
}
