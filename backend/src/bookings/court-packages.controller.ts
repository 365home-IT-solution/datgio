import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtPackagesService,
  planBody,
  planQuery,
  sellBody,
  soldEditBody,
  soldQuery,
} from "./court-packages.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const publicQuery = z.object({ courtId: zId.optional() });

const usableQuery = z.object({
  phone: z.string().trim().min(8).max(20),
  courtId: zId,
  unitIds: z
    .string()
    .optional()
    .transform((text) => (text ? text.split(",").map(Number).filter(Number.isInteger) : [])),
});

/** Gói nhiều buổi dành cho khách: xem gói đang bán và gói của tôi (như `CustomerPackageApiController` của 365sport) */
@ApiTags("court-packages")
@Controller()
export class CourtPackagesController {
  constructor(private readonly packages: CourtPackagesService) {}

  @Public()
  @Get("court-packages")
  @ApiOperation({ summary: "Gói nhiều buổi đang bán, lọc theo sân" })
  plans(@Query(new ZodBody(publicQuery)) query: z.infer<typeof publicQuery>) {
    return this.packages.listPlans({ ...query, status: "active" }, true);
  }

  @ApiBearerAuth()
  @Kinds("customer")
  @Get("court-my-packages")
  @ApiOperation({ summary: "Gói của tôi và số buổi còn lại (sắp hết hạn trước)" })
  mine(@CurrentUser() user: AuthUser) {
    return this.packages.mine(user);
  }
}

/** Quản lý gói nhiều buổi (chỉ admin): gói bán sẵn, bán gói cho khách, danh sách gói đã bán */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-packages")
export class CourtPackagesAdminController {
  constructor(private readonly packages: CourtPackagesService) {}

  @Get("plans")
  @ApiOperation({ summary: "Danh sách gói bán sẵn" })
  plans(@Query(new ZodBody(planQuery)) query: z.infer<typeof planQuery>) {
    return this.packages.listPlans(query);
  }

  @Get("usable")
  @ApiOperation({
    summary: "Gói còn dùng được của khách (theo số điện thoại) cho một sân, hết hạn sớm nhất trước",
  })
  usable(@Query(new ZodBody(usableQuery)) query: z.infer<typeof usableQuery>) {
    return this.packages.usable(query.phone, query.courtId, query.unitIds);
  }

  @Post("plans")
  @ApiBody(doc(planBody))
  @ApiOperation({ summary: "Tạo gói bán sẵn cho một chi nhánh hoặc một số sân chơi" })
  create(@Body(new ZodBody(planBody)) body: z.infer<typeof planBody>) {
    return this.packages.createPlan(body);
  }

  @Patch("plans/:id")
  @ApiBody(doc(planBody))
  @ApiOperation({ summary: "Sửa gói bán sẵn (gói khách đã mua không đổi)" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(planBody)) body: z.infer<typeof planBody>,
  ) {
    return this.packages.updatePlan(id, body);
  }

  @Delete("plans/:id")
  @ApiOperation({ summary: "Xoá gói bán sẵn; gói khách đã mua giữ nguyên" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.packages.deletePlan(id);
  }

  @Post("sell")
  @ApiBody(doc(sellBody))
  @ApiOperation({ summary: "Bán gói cho khách (đã đăng ký hoặc nhập họ tên và số điện thoại)" })
  sell(@CurrentUser() user: AuthUser, @Body(new ZodBody(sellBody)) body: z.infer<typeof sellBody>) {
    return this.packages.sell(user, body);
  }

  @Patch("sold/:id")
  @ApiBody(doc(soldEditBody))
  @ApiOperation({ summary: "Sửa tay gói đã bán: tên, số điện thoại, số buổi còn lại, hạn dùng" })
  editSold(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(soldEditBody)) body: z.infer<typeof soldEditBody>,
  ) {
    return this.packages.editSold(id, body);
  }

  @Get("sold/:id/redemptions")
  @ApiOperation({ summary: "Lịch sử dùng của một gói đã bán" })
  redemptions(@Param("id", new ZodBody(zId)) id: number) {
    return this.packages.redemptionsOf(id);
  }

  @Get("sold")
  @ApiOperation({ summary: "Gói đã bán: còn dùng, hết buổi hoặc hết hạn; tìm theo khách" })
  sold(@Query(new ZodBody(soldQuery)) query: z.infer<typeof soldQuery>) {
    return this.packages.listSold(query);
  }
}
