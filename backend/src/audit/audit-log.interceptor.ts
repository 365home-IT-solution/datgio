import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import type { Request } from "express";
import { type Observable, tap } from "rxjs";
import type { AuthUser } from "../common/access.js";
import { AuditLogService } from "./audit-log.service.js";

const WRITES: Record<string, "create" | "update" | "delete"> = {
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
};

/** Tên đối tượng dễ đọc từ thân yêu cầu (tên, mã, nhãn) */
const labelOf = (body: unknown): string | null => {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  for (const key of ["name", "title", "code", "label", "buyerName"]) {
    if (typeof record[key] === "string" && record[key]) return record[key] as string;
  }
  return null;
};

/** Đoạn đường dẫn là mã đối tượng: số hoặc UUID */
const isId = (part: string) => /^\d+$/.test(part) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(part);

/**
 * Ghi nhật ký mọi thao tác ghi thành công (tạo, sửa, xoá) của tài khoản quản trị, đối tác và nhân viên, như
 * `LogsAuditTrail` của 365sport ghi khi có người đăng nhập thao tác. Khách hàng và route công khai không ghi. Dòng nhật ký
 * giữ giá trị gửi lên (đã bỏ khoá nhạy cảm); chưa lưu giá trị cũ vì thao tác đi qua nhiều dịch vụ.
 */
@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditLogService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const action = WRITES[request.method];
    const user = request.user;
    if (!action || !user || user.kind === "customer") return next.handle();

    return next.handle().pipe(
      tap(() => {
        // `/admin/court-bookings/12/cancel` thành mô-đun `court-bookings`, đối tượng `12`, thao tác `cancel`
        const parts = request.path.split("/").filter(Boolean);
        const start = parts[0] === "admin" ? 1 : 0;
        const rest = parts.slice(start + 1);
        const targetId = rest.find(isId) ?? null;
        const verb = rest.filter((part) => part !== targetId).join("/");
        void this.audit.record({
          user,
          action,
          module: parts[start] ?? "api",
          targetId,
          label: [labelOf(request.body), verb || null].filter(Boolean).join(" - ") || null,
          newValues: request.body,
          ip: request.ip ?? null,
          userAgent: request.get("user-agent") ?? null,
        });
      }),
    );
  }
}
