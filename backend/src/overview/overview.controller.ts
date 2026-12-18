import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { OverviewService } from "./overview.service.js";
import { type RangeQuery, RevenueService, rangeQueryOf } from "./revenue.service.js";
import { TodayService } from "./today.service.js";

const revenueQuery = rangeQueryOf("30d");
const customerQuery = z.object({ q: z.string().trim().min(2).max(100) });

/** Số liệu cho trang Tổng quan của admin (đặt sân hôm nay, doanh thu theo kỳ, số sân) và tìm khách nhanh khi tạo đơn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin")
export class OverviewController {
  constructor(
    private readonly overview: OverviewService,
    private readonly revenue: RevenueService,
    private readonly today: TodayService,
  ) {}

  @Get("customers")
  @ApiOperation({ summary: "Tìm thành viên theo tên hoặc số điện thoại (tối đa 8 kết quả)" })
  customerSearch(@Query(new ZodBody(customerQuery)) query: z.infer<typeof customerQuery>) {
    return this.overview.findCustomers(query.q);
  }

  @Get("today")
  @ApiOperation({ summary: "Đặt sân hôm nay, tin nhắn chưa đọc, nhật ký nhận và trả sân" })
  todayOverview() {
    return this.today.overview();
  }

  @Get("court-stats")
  @ApiOperation({ summary: "Số sân đang hiển thị, đang ẩn, chưa có giá, chưa gán đối tác" })
  courtStats() {
    return this.today.courtStats();
  }

  @Get("revenue")
  @ApiOperation({
    summary:
      "Doanh thu, đơn đặt sân và xếp hạng sân, khách theo kỳ: hôm nay, hôm qua, 7 / 30 / 90 ngày, tháng này, tháng trước, năm nay, năm trước hoặc khoảng ngày tuỳ chọn (range=custom&from=&to=)",
  })
  revenueOverview(@Query(new ZodBody(revenueQuery)) query: RangeQuery) {
    return this.revenue.overview(query);
  }
}
