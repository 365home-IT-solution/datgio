import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  broadcastBody,
  bookingBroadcastBody,
  BroadcastsService,
  broadcastsQuery,
  broadcastIdParam,
} from "./broadcasts.service.js";

/** Thông báo gửi hàng loạt đến khách (chỉ admin): soạn, hẹn giờ, huỷ, xem kết quả gửi */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/broadcasts")
export class BroadcastsAdminController {
  constructor(private readonly broadcasts: BroadcastsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách thông báo hàng loạt, mới nhất trước" })
  list(@Query(new ZodBody(broadcastsQuery)) query: z.infer<typeof broadcastsQuery>) {
    return this.broadcasts.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một thông báo hàng loạt" })
  get(@Param("id", new ZodBody(broadcastIdParam)) id: number) {
    return this.broadcasts.get(id);
  }

  @Post()
  @ApiOperation({
    summary: "Gửi ngay hoặc hẹn giờ thông báo cho mọi khách hoặc theo số điện thoại",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(broadcastBody)) body: z.infer<typeof broadcastBody>,
  ) {
    return this.broadcasts.create(user, body);
  }

  @Post("from-bookings")
  @ApiOperation({ summary: "Gửi thông báo cho khách của các đơn đặt sân đã chọn" })
  createForBookings(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(bookingBroadcastBody)) body: z.infer<typeof bookingBroadcastBody>,
  ) {
    return this.broadcasts.createForBookings(user, body);
  }

  @Post(":id/cancel")
  @ApiOperation({ summary: "Huỷ thông báo đang chờ gửi" })
  cancel(@Param("id", new ZodBody(broadcastIdParam)) id: number) {
    return this.broadcasts.cancel(id);
  }
}
