import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { AuditLogService, auditQuery } from "./audit-log.service.js";

/** Nhật ký thao tác (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/audit-logs")
export class AuditLogController {
  constructor(private readonly audit: AuditLogService) {}

  @Get()
  @ApiOperation({
    summary: "Nhật ký thao tác: lọc theo mô-đun, hành động, người làm và khoảng ngày",
  })
  list(@Query(new ZodBody(auditQuery)) query: z.infer<typeof auditQuery>) {
    return this.audit.list(query);
  }
}
