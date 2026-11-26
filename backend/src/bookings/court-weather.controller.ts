import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { weatherCreateBody, weatherListQuery } from "./bookings.schemas.js";
import { BookingsService } from "./bookings.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Chính sách thời tiết (chỉ admin): khai báo sự kiện thời tiết xấu, kết thúc sớm, hoàn tiền hàng loạt */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-weather")
export class CourtWeatherAdminController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ApiOperation({
    summary:
      "Sự kiện thời tiết (đang hiệu lực, đã kết thúc hoặc tất cả) kèm số đơn còn bị ảnh hưởng",
  })
  list(@Query(new ZodBody(weatherListQuery)) query: z.infer<typeof weatherListQuery>) {
    return this.bookings.listWeatherEvents(query);
  }

  @Post()
  @ApiBody(doc(weatherCreateBody))
  @ApiOperation({
    summary: "Khai báo sự kiện thời tiết xấu cho một sân thể thao trong một khoảng ngày và giờ",
    description:
      "Đơn có khung giờ rơi vào sự kiện được hoàn tiền 100% hoặc đổi lịch miễn phí. Trả `affectedBookings`: số đơn đang bị ảnh hưởng.",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(weatherCreateBody)) body: z.infer<typeof weatherCreateBody>,
  ) {
    return this.bookings.createWeatherEvent(user, body);
  }

  @Post(":id/end")
  @ApiOperation({ summary: "Kết thúc sớm sự kiện thời tiết" })
  end(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.endWeatherEvent(id);
  }

  @Post(":id/refund-all")
  @ApiOperation({
    summary: "Hoàn tiền 100% cho mọi đơn còn bị ảnh hưởng và chưa xử lý của sự kiện",
    description:
      "Mỗi đơn bị huỷ, số đã thu thành khoản hoàn chờ xử lý; đơn chưa thanh toán chỉ bị huỷ. Trả `refunded` (số đơn) và `refundDue` (tổng tiền hoàn).",
  })
  refundAll(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.refundAllWeather(user, id);
  }
}
