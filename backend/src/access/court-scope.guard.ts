import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { isPartnerRole } from "./permissions.js";
import { setCourtScope } from "./court-scope.js";
import { CourtScopeService } from "./court-scope.service.js";
import { PermissionsService } from "./permissions.service.js";

const id = (match: RegExpMatchArray | null) => (match ? Number(match[1]) : null);

/**
 * Áp phạm vi cơ sở cho mọi request `/admin/...` của nhân viên có vai trò hạn chế (sau PermissionsGuard): điền phạm vi để các
 * danh sách tự lọc, và chặn truy cập trực tiếp theo mã đơn, sân, sân chơi hoặc `courtId` trong nội dung ngoài phạm vi. Báo cáo
 * tổng hợp chỉ dành cho tài khoản không bị giới hạn vì cộng dồn mọi cơ sở.
 */
@Injectable()
export class CourtScopeGuard implements CanActivate {
  constructor(
    private readonly permissions: PermissionsService,
    private readonly scopes: CourtScopeService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const user = request.user;
    const path = request.path;
    if (!user || !(path.startsWith("/admin/") || path.startsWith("/partner/portal/"))) return true;
    // Đối tác dùng một số API admin: luôn bị giới hạn trong các sân của chính đối tác đó
    if (user.kind === "partner") {
      if (!user.partnerId) throw apiError(403, "forbidden", "Tài khoản đối tác chưa gắn đối tác.");
    } else if (user.kind !== "admin") return true;
    else if ((await this.permissions.of(user)).full) return true;
    const scope =
      user.kind === "partner" && user.partnerId
        ? await this.scopes.ofPartner(
            user.partnerId,
            user.roles.some(isPartnerRole) ? user.id : null,
          )
        : await this.scopes.of(user);
    setCourtScope(scope);
    if (scope.courtIds === null && scope.ownOnly === null) return true;

    if (path.startsWith("/admin/court-reports")) {
      throw apiError(
        403,
        "court_scope",
        "Báo cáo tổng hợp chỉ dành cho tài khoản không bị giới hạn cơ sở.",
      );
    }
    const courtId =
      id(path.match(/^\/admin\/courts\/(\d+)/)) ??
      id(path.match(/^\/admin\/court-services\/(\d+)/)) ??
      id(path.match(/^\/admin\/court-dashboard\/courts\/(\d+)/)) ??
      id(path.match(/^\/admin\/court-bookings\/holds\/(\d+)/));
    if (courtId !== null) this.scopes.assertCourt(scope, courtId);

    const unitId =
      id(path.match(/^\/admin\/court-dashboard\/units\/(\d+)/)) ??
      id(path.match(/^\/admin\/court-pricing\/units\/(\d+)/));
    if (unitId !== null) await this.scopes.assertUnit(scope, unitId);

    const cameraId = id(path.match(/^\/admin\/cameras\/(\d+)/));
    if (cameraId !== null) await this.scopes.assertCamera(scope, cameraId);

    const bookingId =
      id(path.match(/^\/admin\/court-bookings\/(\d+)(?:\/|$)/)) ??
      id(path.match(/^\/admin\/court-dashboard\/bookings\/(\d+)/));
    if (bookingId !== null) await this.scopes.assertBooking(scope, bookingId);

    // Tạo hoặc xem trước đơn, khoá khung giờ, đặt định kỳ gửi `courtId` trong nội dung
    const body = request.body as { courtId?: unknown } | undefined;
    // Cổng đối tác tự trả 404 cho sân ngoài phạm vi (không lộ sân có tồn tại hay không)
    if (!path.startsWith("/partner/portal/") && body && typeof body.courtId === "number") {
      this.scopes.assertCourt(scope, body.courtId);
    }
    return true;
  }
}
