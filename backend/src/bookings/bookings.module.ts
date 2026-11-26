import { Module } from "@nestjs/common";
import {
  CourtAvailabilityController,
  CourtBookingsAdminController,
  CourtBookingsController,
  CourtRefundsAdminController,
} from "./bookings.controller.js";
import { BookingsService } from "./bookings.service.js";
import { CourtBlocksAdminController } from "./court-blocks.controller.js";
import { CourtBlocksService } from "./court-blocks.service.js";
import { CourtSeriesAdminController } from "./court-series.controller.js";

/** Đặt sân thể thao: giờ trống, báo giá theo bảng giá, giữ chỗ, đơn đặt sân */
@Module({
  controllers: [
    CourtAvailabilityController,
    CourtBookingsController,
    CourtBookingsAdminController,
    CourtRefundsAdminController,
    CourtBlocksAdminController,
    CourtSeriesAdminController,
  ],
  providers: [BookingsService, CourtBlocksService],
  exports: [BookingsService],
})
export class BookingsModule {}
