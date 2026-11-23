import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "@nestjs/passport";
import type { Request } from "express";
import { apiError } from "./errors.js";

/**
 * Loại tài khoản trong access token:
 * - `customer`: khách (bảng customers)
 * - `admin`: users có role nằm trong ADMIN_ROLES
 * - `partner`: users của đối tác (partner_id khác rỗng)
 * - `staff`: users khác
 */
export type AccountKind = "customer" | "admin" | "partner" | "staff";

/** Người dùng đã xác thực, lấy từ access token (gắn vào `req.user`) */
export type AuthUser = {
  id: string;
  kind: AccountKind;
  roles: string[];
  partnerId: string | null;
};

const PUBLIC_KEY = "isPublic";
const KINDS_KEY = "accountKinds";

/** Route không cần đăng nhập (đăng nhập, gửi OTP, kiểm tra sống...) */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** Chỉ cho các loại tài khoản này, vd `@Kinds("admin")` */
export const Kinds = (...kinds: AccountKind[]) => SetMetadata(KINDS_KEY, kinds);

/** `@CurrentUser() user: AuthUser` trong controller */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<Request & { user: AuthUser }>().user,
);

/** Mọi route cần access token hợp lệ (Bearer), trừ route gắn `@Public()`. Gắn toàn cục. */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    return isPublic ? true : super.canActivate(context);
  }

  handleRequest<TUser>(error: unknown, user: TUser | false): TUser {
    if (error || !user) {
      throw apiError(401, "unauthorized", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }
    return user;
  }
}

/** Kiểm tra `@Kinds(...)` sau khi JwtAuthGuard đã xác thực. Gắn toàn cục. */
@Injectable()
export class KindsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const kinds = this.reflector.getAllAndOverride<AccountKind[] | undefined>(KINDS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!kinds?.length) return true;
    const user = context.switchToHttp().getRequest<Request & { user?: AuthUser }>().user;
    if (!user || !kinds.includes(user.kind)) {
      throw apiError(403, "forbidden", "Tài khoản không có quyền thực hiện thao tác này.");
    }
    return true;
  }
}
