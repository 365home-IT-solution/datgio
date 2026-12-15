import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { BookingExtrasService } from "./booking-extras.service.js";
import { addSlotsBody, extraBody } from "./bookings.schemas.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Đặt thêm vào đơn đã đặt (chỉ admin): dịch vụ, phụ thu, giảm giá, khung giờ */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/court-bookings/:id")
export class BookingExtrasAdminController {
  constructor(private readonly extras: BookingExtrasService) {}

  @Get("extras")
  @ApiOperation({ summary: "Các khoản phát sinh của đơn (kể cả khoản đã gỡ)" })
  list(@Param("id", new ZodBody(zId)) id: number) {
    return this.extras.list(id);
  }

  @Get("extra-services")
  @ApiOperation({ summary: "Dịch vụ của sân có thể thêm vào đơn, kèm giá áp dụng" })
  services(@Param("id", new ZodBody(zId)) id: number) {
    return this.extras.services(id);
  }

  @Post("extras")
  @ApiBody(doc(extraBody))
  @ApiOperation({
    summary: "Thêm dịch vụ, phụ thu hoặc giảm giá vào đơn",
    description:
      "Tổng tiền của đơn đổi theo khoản vừa thêm; số còn phải thu là `totalAmount - paidAmount`, thu bằng `collect`. Giảm giá không được làm tổng tiền thấp hơn số đã thu.",
  })
  add(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(extraBody)) body: z.infer<typeof extraBody>,
  ) {
    return this.extras.add(user, id, body);
  }

  @Delete("extras/:extraId")
  @ApiOperation({
    summary: "Gỡ một khoản phát sinh",
    description:
      "Không gỡ được khoản đã khiến số đã thu vượt tổng tiền mới (`extra_already_paid`).",
  })
  remove(
    @Param("id", new ZodBody(zId)) id: number,
    @Param("extraId", new ZodBody(zId)) extraId: number,
  ) {
    return this.extras.remove(id, extraId);
  }

  @Post("slots")
  @ApiBody(doc(addSlotsBody))
  @ApiOperation({
    summary: "Thêm khung giờ vào đơn",
    description:
      "Cùng cơ sở của đơn (sân chơi nào cũng được); kiểm tra trùng, giữ chỗ và khoá giờ như lúc đặt; giá theo bảng giá.",
  })
  addSlots(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(addSlotsBody)) body: z.infer<typeof addSlotsBody>,
  ) {
    return this.extras.addSlots(user, id, body);
  }
}

/** Dịch vụ của một sân thể thao, cho form tạo đơn (chưa có đơn để hỏi theo đơn) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-services")
export class CourtServicesAdminController {
  constructor(private readonly extras: BookingExtrasService) {}

  @Kinds("admin", "partner")
  @Get(":courtId")
  @ApiOperation({ summary: "Dịch vụ đang bật của sân thể thao, kèm giá áp dụng" })
  list(@Param("courtId", new ZodBody(zId)) courtId: number) {
    return this.extras.servicesOfCourt(courtId);
  }
}
