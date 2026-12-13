import { Controller, Query, Req, Sse } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import type { Request } from "express";
import { map, type Observable } from "rxjs";
import { z } from "zod";
import { Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { CourtEventsService } from "./court-events.service.js";

const query = z.object({ court: zId.optional() });

/** Luồng tin thời gian thực của lưới giờ đặt sân (công khai, chỉ báo "có thay đổi") */
@ApiTags("courts")
@Controller("court-events")
export class CourtEventsController {
  constructor(private readonly events: CourtEventsService) {}

  @Public()
  @SkipThrottle()
  @Sse()
  @ApiOperation({
    summary:
      "Server-Sent Events: tin `changed` khi lưới giờ của sân đổi (bỏ `court` để nghe mọi sân)",
  })
  stream(
    @Query(new ZodBody(query)) params: z.infer<typeof query>,
    @Req() request: Request,
  ): Observable<{ type: string; data: { courtId: number | null } }> {
    return this.events
      .stream(params.court ?? null, request.ip ?? "unknown")
      .pipe(map((event) => ({ type: event.type, data: event.data })));
  }
}
