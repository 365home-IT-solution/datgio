import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PartnerSubscriptionsService } from "./partner-subscriptions.service.js";

/** Đường dẫn đối tác hết hạn vẫn dùng được: đăng nhập/đăng xuất và trang gói để thanh toán gia hạn */
const OPEN = ["/auth/", "/partner/subscription"];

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
    if (!gate.locked) return true;
    throw apiError(
      402,
      "subscription_expired",
      "Gói dịch vụ đã hết hạn. Vui lòng gia hạn để tiếp tục sử dụng.",
    );
  }
}
