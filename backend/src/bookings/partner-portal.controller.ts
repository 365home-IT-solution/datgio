import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  type PortalBookingInput,
  type PortalCourtInput,
  PartnerPortalService,
  portalBookingBody,
  portalCourtBody,
  portalBookingsQuery,
  portalCalendarQuery,
} from "./partner-portal.service.js";

/** Khu đối tác của chủ sân: chỉ dữ liệu sân thuộc đối tác đang đăng nhập (gói hết hạn thì bị khoá, trả 402) */
@ApiTags("partner")
@ApiBearerAuth()
@Kinds("partner")
@Controller("partner/portal")
export class PartnerPortalController {
  constructor(private readonly portal: PartnerPortalService) {}

  @Get("overview")
  @ApiOperation({ summary: "Đơn hôm nay và số liệu tháng của các sân của tôi" })
  overview(@CurrentUser() user: AuthUser) {
    return this.portal.overview(user);
  }

  @Get("courts")
  @ApiOperation({ summary: "Sân của tôi" })
  courts(@CurrentUser() user: AuthUser) {
    return this.portal.courts(user);
  }

  @Get("bookings")
  @ApiOperation({ summary: "Đơn đặt sân ở các sân của tôi" })
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(portalBookingsQuery)) query: z.infer<typeof portalBookingsQuery>,
  ) {
    return this.portal.list(user, query);
  }

  @Get("calendar")
  @ApiOperation({ summary: "Lịch giờ một ngày của một sân của tôi" })
  calendar(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(portalCalendarQuery)) query: z.infer<typeof portalCalendarQuery>,
  ) {
    return this.portal.calendar(user, query);
  }

  @Post("bookings/:id/check-in")
  @HttpCode(200)
  @ApiOperation({ summary: "Nhận sân" })
  checkIn(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.portal.checkIn(user, id);
  }

  @Post("bookings/:id/check-out")
  @HttpCode(200)
  @ApiOperation({ summary: "Trả sân" })
  checkOut(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.portal.checkOut(user, id);
  }

  @Get("courts/:id")
  @ApiOperation({ summary: "Chi tiết sân của tôi: thông tin, sân chơi, khung giờ và giá" })
  court(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.portal.court(user, id);
  }

  @Patch("courts/:id")
  @ApiOperation({
    summary: "Sửa sân của tôi: tên, mô tả, địa chỉ, ẩn hiện, sân chơi, khung giờ, giá",
  })
  updateCourt(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(portalCourtBody)) body: PortalCourtInput,
  ) {
    return this.portal.updateCourt(user, id, body);
  }

  @Post("bookings/preview")
  @HttpCode(200)
  @ApiOperation({ summary: "Xem trước giá đơn tại quầy (không giữ chỗ, không lưu)" })
  preview(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(portalBookingBody)) body: PortalBookingInput,
  ) {
    return this.portal.previewBooking(user, body);
  }

  @Post("bookings")
  @ApiOperation({ summary: "Tạo đơn tại quầy cho khách đến trực tiếp" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(portalBookingBody)) body: PortalBookingInput,
  ) {
    return this.portal.createBooking(user, body);
  }
}
