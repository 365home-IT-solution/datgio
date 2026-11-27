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
import { BankTransferService } from "./bank-transfer.service.js";
import { Pay2sWebhookController } from "./pay2s-webhook.controller.js";
import { BookingExtrasService } from "./booking-extras.service.js";
import { BookingLifecycleService } from "./booking-lifecycle.service.js";
import { PriceLogsService } from "../courts/price-logs.service.js";
import { BookingsService } from "./bookings.service.js";
import { CourtBlocksAdminController } from "./court-blocks.controller.js";
import { CourtBlocksService } from "./court-blocks.service.js";
import { CourtCleaningAdminController } from "./court-cleaning.controller.js";
import { CourtCleaningService } from "./court-cleaning.service.js";
import { PriceBoardsAdminController } from "./price-boards.controller.js";
import { PriceBoardsService } from "./price-boards.service.js";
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
    CourtCleaningAdminController,
    CourtServicesAdminController,
    PriceBoardsAdminController,
    Pay2sWebhookController,
  ],
  providers: [
    BookingsService,
    CourtBlocksService,
    BookingExtrasService,
    BookingLifecycleService,
    CourtCleaningService,
    PriceBoardsService,
    PriceLogsService,
    BankTransferService,
  ],
  exports: [BookingsService],
})
export class BookingsModule {}
