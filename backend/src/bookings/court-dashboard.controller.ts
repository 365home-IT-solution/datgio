import { Body, Controller, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  blockBody,
  boardDaysQuery,
  CourtDashboardService,
  descriptionBody,
  pricingBody,
  statsQuery,
} from "./court-dashboard.service.js";

const idPipe = () => new ZodBody(zId);

/** Khối "Tình trạng sân" ở Tổng quan: đơn theo sân chơi, lưới ngày × khung giờ, khoá khung giờ, xem nhanh đơn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-dashboard")
export class CourtDashboardController {
  constructor(private readonly dashboard: CourtDashboardService) {}

  @Get("overview")
  @ApiOperation({ summary: "Đơn đang giữ chỗ theo từng sân chơi, kèm số đơn theo cơ sở" })
  overview() {
    return this.dashboard.overview();
  }

  @Get("courts/:courtId/grid")
  @ApiOperation({
    summary: "Lưới ngày × khung giờ của mọi sân chơi trong một cơ sở (tối đa 15 ngày)",
  })
  grid(
    @CurrentUser() user: AuthUser,
    @Param("courtId", idPipe()) courtId: number,
    @Query(new ZodBody(boardDaysQuery)) query: z.infer<typeof boardDaysQuery>,
  ) {
    return this.dashboard.grid(user, courtId, query.days, query.offset);
  }

  @Post("units/:unitId/block")
  @ApiOperation({ summary: "Khoá dài hạn các ô khung giờ × ngày đã chọn" })
  block(
    @CurrentUser() user: AuthUser,
    @Param("unitId", idPipe()) unitId: number,
    @Body(new ZodBody(blockBody)) body: z.infer<typeof blockBody>,
  ) {
    return this.dashboard.block(user, unitId, body);
  }

  @Post("units/:unitId/unblock")
  @ApiOperation({ summary: "Mở khoá hàng loạt các ô đã khoá" })
  unblock(
    @Param("unitId", idPipe()) unitId: number,
    @Body(new ZodBody(blockBody)) body: z.infer<typeof blockBody>,
  ) {
    return this.dashboard.unblock(unitId, body);
  }

  @Get("units/:unitId/stats")
  @ApiOperation({
    summary: "Doanh thu, số đơn, doanh thu theo tháng và tần suất khung giờ của sân chơi",
  })
  stats(
    @Param("unitId", idPipe()) unitId: number,
    @Query(new ZodBody(statsQuery)) query: z.infer<typeof statsQuery>,
  ) {
    return this.dashboard.stats(unitId, query.year);
  }

  @Get("bookings/:id/quick")
  @ApiOperation({ summary: "Thông tin nhanh của đơn: khách, ghi chú, tổng thanh toán" })
  quick(@Param("id", idPipe()) id: number) {
    return this.dashboard.quickInfo(id);
  }

  @Put("bookings/:id/description")
  @ApiOperation({ summary: "Sửa ghi chú của đơn ngay trong popup" })
  describe(
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(descriptionBody)) body: z.infer<typeof descriptionBody>,
  ) {
    return this.dashboard.setDescription(id, body);
  }
}

/** Giá sân chơi sửa nhanh từ Tổng quan; thuộc mô-đun Sân nên chỉ vai trò có quyền sửa sân mới đổi được */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-pricing")
export class CourtPricingController {
  constructor(private readonly dashboard: CourtDashboardService) {}

  @Get("units/:unitId")
  @ApiOperation({
    summary: "Giá từng khung giờ, giảm giá full sân, giảm theo số khung và khuyến mãi của sân chơi",
  })
  get(@Param("unitId", idPipe()) unitId: number) {
    return this.dashboard.pricing(unitId);
  }

  @Put("units/:unitId")
  @ApiOperation({ summary: "Lưu giá, giảm giá và khuyến mãi gắn vào từng khung giờ" })
  save(
    @CurrentUser() user: AuthUser,
    @Param("unitId", idPipe()) unitId: number,
    @Body(new ZodBody(pricingBody)) body: z.infer<typeof pricingBody>,
  ) {
    return this.dashboard.savePricing(user, unitId, body);
  }
}
