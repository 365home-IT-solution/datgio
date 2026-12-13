import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { seriesCancelBody, seriesCreateBody, seriesListQuery } from "./bookings.schemas.js";
import { BookingsService } from "./bookings.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Đặt định kỳ theo tuần (chỉ admin): tạo chuỗi, danh sách, chi tiết và huỷ cả chuỗi */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-series")
export class CourtSeriesAdminController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách chuỗi đặt định kỳ, tìm theo tên hoặc SĐT người đặt" })
  list(@Query(new ZodBody(seriesListQuery)) query: z.infer<typeof seriesListQuery>) {
    return this.bookings.listSeries(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một chuỗi và các buổi (mỗi buổi là một đơn)" })
  detail(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.seriesDetail(id);
  }

  @Post()
  @ApiBody(doc(seriesCreateBody))
  @ApiOperation({
    summary: "Tạo chuỗi đặt định kỳ: mỗi tuần một đơn cùng sân chơi và khung giờ",
    description:
      "`dryRun = true` chỉ trả ngày nào đặt được (kèm giá) và ngày nào không (kèm lý do). Có ngày không đặt được thì trả 409 `series_conflict` trừ khi `skipUnavailable = true`.",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(seriesCreateBody)) body: z.infer<typeof seriesCreateBody>,
  ) {
    return this.bookings.createSeries(user, body);
  }

  @Post(":id/cancel")
  @ApiBody(doc(seriesCancelBody))
  @ApiOperation({
    summary: "Huỷ các buổi chưa diễn ra của chuỗi",
    description:
      "Mỗi buổi huỷ theo quy tắc huỷ của admin, tiền hoàn theo chính sách của cơ sở. Trả `cancelled` (số buổi đã huỷ) và `refundDue` (tổng tiền hoàn chờ xử lý).",
  })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(seriesCancelBody)) body: z.infer<typeof seriesCancelBody>,
  ) {
    return this.bookings.cancelSeries(user, id, body.reason ?? null);
  }
}
