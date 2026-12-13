import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtCouponsService,
  couponBody,
  couponCheckBody,
  couponListQuery,
} from "./court-coupons.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Mã giảm giá của khách đã đăng nhập: xem mã của tôi và kiểm tra một mã trước khi đặt */
@ApiTags("court-coupons")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-coupons")
export class CourtCouponsController {
  constructor(private readonly coupons: CourtCouponsService) {}

  @Get("mine")
  @ApiOperation({
    summary: "Mã giảm giá của tôi (gán riêng hoặc qua danh sách gán)",
    description:
      "Mặc định chỉ mã còn dùng được; `?all=1` trả cả mã hết hạn, đã tắt, hết lượt, chưa đến ngày kèm `state`.",
  })
  mine(@CurrentUser() user: AuthUser, @Query("all") all?: string) {
    return this.coupons.mine(user, all === "1");
  }

  @Post("check")
  @ApiBody(doc(couponCheckBody))
  @ApiOperation({ summary: "Kiểm tra mã: số tiền được giảm, không tạo đơn, không tăng lượt dùng" })
  check(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(couponCheckBody)) body: z.infer<typeof couponCheckBody>,
  ) {
    return this.coupons.check(user, body);
  }
}

/** Kiểm tra mã cho khách vãng lai: mã cá nhân không dùng được vì không có tài khoản */
@ApiTags("guest")
@Controller("guest/court-coupons")
export class GuestCourtCouponsController {
  constructor(private readonly coupons: CourtCouponsService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("check")
  @ApiBody(doc(couponCheckBody))
  @ApiOperation({ summary: "Khách vãng lai kiểm tra mã giảm giá" })
  check(@Body(new ZodBody(couponCheckBody)) body: z.infer<typeof couponCheckBody>) {
    return this.coupons.check(null, body);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/court-coupons")
export class CourtCouponsAdminController {
  constructor(private readonly coupons: CourtCouponsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách mã giảm giá" })
  list(@Query(new ZodBody(couponListQuery)) query: z.infer<typeof couponListQuery>) {
    return this.coupons.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một mã giảm giá" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.coupons.get(id);
  }

  @Post()
  @ApiBody(doc(couponBody))
  @ApiOperation({ summary: "Tạo mã giảm giá" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(couponBody)) body: z.infer<typeof couponBody>,
  ) {
    return this.coupons.create(user, body);
  }

  @Patch(":id")
  @ApiBody(doc(couponBody))
  @ApiOperation({ summary: "Sửa mã giảm giá" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(couponBody)) body: z.infer<typeof couponBody>,
  ) {
    return this.coupons.update(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá mã giảm giá chưa dùng; mã đã dùng thì chỉ tắt được" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.coupons.remove(id);
  }
}
