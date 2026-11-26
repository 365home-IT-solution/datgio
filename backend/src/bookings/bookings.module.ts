import { Module } from "@nestjs/common";
import {
  CourtAvailabilityController,
  CourtBookingsAdminController,
  CourtBookingsController,
  CourtRefundsAdminController,
} from "./bookings.controller.js";
import {
  BookingExtrasAdminController,
  CourtServicesAdminController,
} from "./booking-extras.controller.js";
import { BookingExtrasService } from "./booking-extras.service.js";
import { BookingsService } from "./bookings.service.js";
import { CourtBlocksAdminController } from "./court-blocks.controller.js";
import { CourtBlocksService } from "./court-blocks.service.js";
import { CourtSeriesAdminController } from "./court-series.controller.js";
import { CourtWeatherAdminController } from "./court-weather.controller.js";
import { GuestBookingsController } from "./guest-bookings.controller.js";

/** Đặt sân thể thao: giờ trống, báo giá theo bảng giá, giữ chỗ, đơn đặt sân */
@Module({
  controllers: [
    CourtAvailabilityController,
    CourtBookingsController,
    CourtBookingsAdminController,
    CourtRefundsAdminController,
    CourtBlocksAdminController,
    CourtSeriesAdminController,
    CourtWeatherAdminController,
    GuestBookingsController,
    BookingExtrasAdminController,
    CourtServicesAdminController,
  ],
  providers: [BookingsService, CourtBlocksService, BookingExtrasService],
  exports: [BookingsService],
})
export class BookingsModule {}
