import { Module } from "@nestjs/common";
import { OverviewController } from "./overview.controller.js";
import { OverviewService } from "./overview.service.js";
import { RevenueService } from "./revenue.service.js";
import { TodayService } from "./today.service.js";

/** Trang Tổng quan của admin: doanh thu và đặt sân theo kỳ, việc hôm nay, số sân */
@Module({
  controllers: [OverviewController],
  providers: [OverviewService, RevenueService, TodayService],
})
export class OverviewModule {}
