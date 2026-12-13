import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtPromotionsService,
  promotionBody,
  promotionListQuery,
} from "./court-promotions.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Khuyến mãi theo khung giờ (chỉ admin): giảm hoặc tăng giá, tính khi khách đặt và báo giá */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/court-promotions")
export class CourtPromotionsAdminController {
  constructor(private readonly promotions: CourtPromotionsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách khuyến mãi theo khung giờ" })
  list(@Query(new ZodBody(promotionListQuery)) query: z.infer<typeof promotionListQuery>) {
    return this.promotions.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một khuyến mãi" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.promotions.get(id);
  }

  @Post()
  @ApiBody(doc(promotionBody))
  @ApiOperation({ summary: "Tạo khuyến mãi và gắn vào các khung giờ của sân chơi" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(promotionBody)) body: z.infer<typeof promotionBody>,
  ) {
    return this.promotions.create(user, body);
  }

  @Patch(":id")
  @ApiBody(doc(promotionBody))
  @ApiOperation({ summary: "Sửa khuyến mãi (gắn lại các khung giờ theo phạm vi mới)" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(promotionBody)) body: z.infer<typeof promotionBody>,
  ) {
    return this.promotions.update(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá khuyến mãi; đơn đã đặt không đổi" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.promotions.remove(id);
  }
}
