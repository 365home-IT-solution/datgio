import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { blockBody, blockListQuery } from "./bookings.schemas.js";
import { CourtBlocksService } from "./court-blocks.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Khoá khung giờ / đóng sân tạm (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-blocks")
export class CourtBlocksAdminController {
  constructor(private readonly blocks: CourtBlocksService) {}

  @Get()
  @ApiOperation({ summary: "Các khoá khung giờ còn hiệu lực, tuỳ chọn theo cơ sở" })
  list(@Query(new ZodBody(blockListQuery)) query: z.infer<typeof blockListQuery>) {
    return this.blocks.list(query);
  }

  @Post()
  @ApiBody(doc(blockBody))
  @ApiOperation({
    summary:
      "Khoá một khoảng giờ của một sân chơi (hoặc mọi sân chơi của cơ sở) trong một khoảng ngày",
    description:
      "Bỏ `unitId` = khoá mọi sân chơi của cơ sở; giờ mặc định cả ngày. Trả `affectedBookings`: số đơn đã đặt nằm trong khoảng khoá (không tự huỷ).",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(blockBody)) body: z.infer<typeof blockBody>,
  ) {
    return this.blocks.create(user, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Mở lại: xoá khoá khung giờ" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.blocks.remove(id);
  }
}
