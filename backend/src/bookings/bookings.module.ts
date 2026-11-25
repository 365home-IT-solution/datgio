import { Module } from "@nestjs/common";
import {
  AdminNavBadgesController,
  CourtAvailabilityController,
  CourtBookingsAdminController,
  CourtBookingsController,
  CourtRefundsAdminController,
} from "./bookings.controller.js";
import { BookingsService } from "./bookings.service.js";

/** Đặt sân thể thao: giờ trống, báo giá theo bảng giá, giữ chỗ, đơn đặt sân */
@Module({
  controllers: [
    CourtAvailabilityController,
    CourtBookingsController,
    CourtBookingsAdminController,
    CourtRefundsAdminController,
    AdminNavBadgesController,
  ],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
