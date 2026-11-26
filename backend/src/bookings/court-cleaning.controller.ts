import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { CourtCleaningService } from "./court-cleaning.service.js";

const cleaningQuery = z.object({
  status: z.enum(["dirty", "all"]).default("dirty"),
  courtId: zId.optional(),
});

/** Vệ sinh và dọn sân (chỉ admin): sân chơi cần dọn, xác nhận đã dọn, đánh dấu cần dọn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-cleaning")
export class CourtCleaningAdminController {
  constructor(private readonly cleaning: CourtCleaningService) {}

  @Get()
  @ApiOperation({
    summary: "Sân chơi cần dọn (mặc định) hoặc mọi sân chơi, kèm số sân đang cần dọn",
  })
  list(@Query(new ZodBody(cleaningQuery)) query: z.infer<typeof cleaningQuery>) {
    return this.cleaning.list(query.status, query.courtId);
  }

  @Post(":unitId/clean")
  @ApiOperation({ summary: "Xác nhận đã dọn xong sân chơi" })
  clean(@CurrentUser() user: AuthUser, @Param("unitId", new ZodBody(zId)) unitId: number) {
    return this.cleaning.markClean(user, unitId);
  }

  @Post(":unitId/dirty")
  @ApiOperation({ summary: "Đánh dấu sân chơi cần dọn" })
  dirty(@Param("unitId", new ZodBody(zId)) unitId: number) {
    return this.cleaning.markDirty(unitId);
  }
}
