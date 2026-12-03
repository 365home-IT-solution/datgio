import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { CourtReportsService, reportQuery } from "./court-reports.service.js";

/** Báo cáo đặt sân (chỉ admin), theo `ReportController` của 365sport; lọc theo kỳ như trang Tổng quan */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-reports")
export class CourtReportsAdminController {
  constructor(private readonly reports: CourtReportsService) {}

  @Get("revenue")
  @ApiOperation({ summary: "Báo cáo doanh thu: doanh số và doanh thu từng sân trong kỳ" })
  revenue(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.revenue(query);
  }

  @Get("bookings")
  @ApiOperation({
    summary: "Báo cáo đặt sân: đặt theo thời gian, top nhân viên tạo đơn, tỷ lệ huỷ",
  })
  bookings(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.bookings(query);
  }

  @Get("customers")
  @ApiOperation({
    summary: "Báo cáo khách hàng: khách mới, quay lại, vãng lai, top chi tiêu, theo hạng",
  })
  customers(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.customers(query);
  }

  @Get("courts")
  @ApiOperation({ summary: "Báo cáo sân: công suất, xếp hạng doanh thu, khung giờ đặt nhiều" })
  courts(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.courts(query);
  }

  @Get("reception")
  @ApiOperation({ summary: "Báo cáo lễ tân: lượt nhận sân, trả sân theo nhân viên, vắng mặt" })
  reception(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.reception(query);
  }

  @Get("finance")
  @ApiOperation({ summary: "Báo cáo tài chính: thu chi theo ngày, giảm giá, còn phải thu" })
  finance(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.finance(query);
  }

  @Get("end-of-day")
  @ApiOperation({
    summary: "Báo cáo cuối ngày: thu chi, phương thức thanh toán, tổng kết bán hàng",
  })
  endOfDay(@Query(new ZodBody(reportQuery)) query: z.infer<typeof reportQuery>) {
    return this.reports.endOfDay(query);
  }
}
