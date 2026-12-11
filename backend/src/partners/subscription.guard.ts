import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PartnerSubscriptionsService } from "./partner-subscriptions.service.js";
import type { PlanFeature } from "./subscription-plans.service.js";

/** Đường dẫn đối tác hết hạn vẫn dùng được: đăng nhập/đăng xuất và trang gói để thanh toán gia hạn */
const OPEN = ["/auth/", "/partner/subscription"];

/**
 * Đường dẫn của đối tác cần gói có tính năng tương ứng (như `GatedByFeature` + `Partner::hasFeature()` của 365sport).
 * Khoá cụ thể đặt trước khoá chung; sân, đặt sân, khuyến mãi và camera còn được chặn ngay trong service.
 */
const FEATURE_PATHS: [string, PlanFeature][] = [
  ["/admin/staff-users/scope", "staff_permissions"],
  ["/admin/staff-users", "staff_accounts"],
  ["/admin/roles", "staff_roles"],
  ["/admin/court-coupons", "coupons"],
  ["/admin/court-promotions", "promotions"],
  ["/admin/court-packages", "packages"],
  ["/admin/court-package-orders", "packages"],
  ["/admin/warehouse-", "warehouse"],
  ["/admin/court-price-boards", "price_boards"],
  ["/admin/court-corporate", "corporate"],
  ["/admin/audit-logs", "audit_logs"],
  ["/admin/court-reports", "reports"],
  ["/admin/cameras", "camera"],
  ["/admin/camera-", "camera"],
];

/**
 * Khoá API của đối tác khi gói dịch vụ hết hạn (402, như `SubscriptionGate` của 365sport); chỉ còn trang gói để gia hạn.
 * Đối tác nền tảng và đối tác chưa có đăng ký gói không bị khoá. Gắn toàn cục sau JwtAuthGuard.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly subscriptions: PartnerSubscriptionsService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const user = request.user;
    if (!user || user.kind !== "partner" || !user.partnerId) return true;
    if (OPEN.some((prefix) => request.path.startsWith(prefix))) return true;
    const gate = await this.subscriptions.lockOf(user.partnerId);
    if (gate.locked) {
      throw apiError(
        402,
        "subscription_expired",
        "Gói dịch vụ đã hết hạn. Vui lòng gia hạn để tiếp tục sử dụng.",
      );
    }
    const path = request.path.replace(/\/+$/, "");
    const scoped = /^\/admin\/staff-users\/[^/]+\/scope$/.test(path)
      ? "/admin/staff-users/scope"
      : path;
    const required = FEATURE_PATHS.find(([prefix]) => scoped.startsWith(prefix));
    if (required) await this.subscriptions.assertFeature(user.partnerId, required[1]);
    return true;
  }
}
