import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import type { Request } from "express";
import { type Observable, tap } from "rxjs";
import { CourtEventsService } from "./court-events.service.js";

const WRITES = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** Đường dẫn làm đổi lưới giờ: đặt, huỷ, đổi, thu tiền, chặn giờ, giữ chỗ, webhook tiền về */
const AFFECTS_GRID = /^\/(admin\/)?(court-|courts|guest\/court|webhooks\/pay2s)/;

/** Các thao tác POST chỉ đọc hoặc không đụng tới khung giờ: không cần báo */
const NO_GRID_CHANGE =
  /\/(quote|preview|check|extra-charge-qr|read-all|invoice|issue|reject|reject-proof|reject-transfer|payment-proof|clean|dirty|check-in-scan|sell|plans|confirm)$/;

/** Mã sân trong kết quả trả về (nếu có) để chỉ báo đúng sân; không biết thì báo mọi sân */
function courtIdOf(result: unknown): number | null {
  if (!result || typeof result !== "object") return null;
  const record = result as { courtId?: unknown; court?: { id?: unknown } };
  const id = record.courtId ?? record.court?.id;
  return typeof id === "number" ? id : null;
}

/**
 * Sau mỗi thao tác ghi thành công có thể làm đổi lưới giờ thì báo cho các trang đang mở (xem `CourtEventsService`). Gắn
 * toàn cục; chỉ đọc đường dẫn và kết quả, không đổi gì của thao tác.
 */
@Injectable()
export class CourtEventsInterceptor implements NestInterceptor {
  constructor(private readonly events: CourtEventsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    const request = context.switchToHttp().getRequest<Request>();
    if (
      !WRITES.has(request.method) ||
      !AFFECTS_GRID.test(request.path) ||
      NO_GRID_CHANGE.test(request.path)
    ) {
      return next.handle();
    }
    return next.handle().pipe(tap((result) => this.events.changed(courtIdOf(result))));
  }
}
