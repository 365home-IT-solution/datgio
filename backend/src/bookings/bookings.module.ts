import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { CourtsModule } from "../courts/courts.module.js";
import { CustomersModule } from "../customers/customers.module.js";
import { MediaModule } from "../media/media.module.js";
import { WarehouseModule } from "../warehouse/warehouse.module.js";
import { PartnersModule } from "../partners/partners.module.js";
import {
  CourtAvailabilityController,
  CourtBookingsAdminController,
  CourtBookingsController,
  CourtPaymentsAdminController,
  CourtRefundsAdminController,
} from "./bookings.controller.js";
import {
  BookingExtrasAdminController,
  CourtServicesAdminController,
} from "./booking-extras.controller.js";
import { BankTransferService } from "./bank-transfer.service.js";
import { CourtEventsController } from "./court-events.controller.js";
import { CourtEventsInterceptor } from "./court-events.interceptor.js";
import { CourtEventsService } from "./court-events.service.js";
import {
  CourtPackageOrdersAdminController,
  CourtPackageOrdersController,
  GuestPackageOrdersController,
} from "./court-package-orders.controller.js";
import { CourtPackageOrdersService } from "./court-package-orders.service.js";
import { Pay2sWebhookController } from "./pay2s-webhook.controller.js";
import {
  CourtOpenMatchAdminController,
  CourtOpenMatchCustomerController,
} from "./court-open-match.controller.js";
import { CourtOpenMatchService } from "./court-open-match.service.js";
import { CorporateAdminController } from "./corporate.controller.js";
import { CorporateService } from "./corporate.service.js";
import { CourtCoachAdminController, CourtCoachPublicController } from "./court-coach.controller.js";
import { CourtCoachService } from "./court-coach.service.js";
import { AdminPartnerPayosController, PartnerPayosController } from "./payos.controller.js";
import { PayosService } from "./payos.service.js";
import { PayosWebhookController } from "./payos-webhook.controller.js";
import { SepayWebhookController } from "./sepay-webhook.controller.js";
import { BookingExtrasService } from "./booking-extras.service.js";
import { BookingLifecycleService } from "./booking-lifecycle.service.js";
import {
  CourtNotificationsController,
  GuestCourtNotificationsController,
} from "./booking-reminders.controller.js";
import { BookingRemindersService } from "./booking-reminders.service.js";
import { PriceLogsService } from "../courts/price-logs.service.js";
import { BookingsService } from "./bookings.service.js";
import { PartnerPortalController } from "./partner-portal.controller.js";
import { PartnerPortalService } from "./partner-portal.service.js";
import { CourtDashboardController, CourtPricingController } from "./court-dashboard.controller.js";
import { CourtDashboardService } from "./court-dashboard.service.js";
import { CourtBlocksAdminController } from "./court-blocks.controller.js";
import { CourtBlocksService } from "./court-blocks.service.js";
import { PriceBoardsAdminController } from "./price-boards.controller.js";
import { PriceBoardsService } from "./price-boards.service.js";
import { CourtSeriesAdminController } from "./court-series.controller.js";
import { GuestBookingsController } from "./guest-bookings.controller.js";
import {
  CourtCouponsAdminController,
  CourtCouponsController,
  GuestCourtCouponsController,
} from "./court-coupons.controller.js";
import { BookingSelfExtrasService } from "./booking-self-extras.service.js";
import { BookingDiscountService } from "./booking-discount.service.js";
import {
  CourtRatingsAdminController,
  CourtRatingsCustomerController,
  CourtRatingsPublicController,
} from "./court-ratings.controller.js";
import { CourtRatingsService } from "./court-ratings.service.js";
import { CourtWaitlistController } from "./court-waitlist.controller.js";
import { CourtWaitlistService } from "./court-waitlist.service.js";
import {
  CourtInvoicesAdminController,
  CourtInvoicesController,
} from "./court-invoices.controller.js";
import { CourtInvoicesService } from "./court-invoices.service.js";
import {
  CourtPackagesAdminController,
  CourtPackagesController,
} from "./court-packages.controller.js";
import { CourtPackagesService } from "./court-packages.service.js";
import {
  CourtProofsAdminController,
  CourtProofsController,
  GuestProofsController,
} from "./court-proofs.controller.js";
import { CourtProofsService } from "./court-proofs.service.js";
import { CourtReportsAdminController } from "./court-reports.controller.js";
import {
  CourtSettlementsAdminController,
  CourtSettlementsPartnerController,
} from "./court-settlements.controller.js";
import { CourtSettlementsService } from "./court-settlements.service.js";
import { CourtReportsService } from "./court-reports.service.js";
import { CourtPromotionsAdminController } from "./court-promotions.controller.js";
import { CourtPromotionsService } from "./court-promotions.service.js";
import { CourtCouponsService } from "./court-coupons.service.js";

/** Đặt sân thể thao: giờ trống, báo giá theo bảng giá, giữ chỗ, đơn đặt sân */
@Module({
  imports: [MediaModule, CourtsModule, CustomersModule, PartnersModule, WarehouseModule],
  controllers: [
    PartnerPortalController,
    CourtAvailabilityController,
    CourtBookingsController,
    CourtBookingsAdminController,
    CourtDashboardController,
    CourtPricingController,
    CourtRefundsAdminController,
    CourtPaymentsAdminController,
    CourtBlocksAdminController,
    CourtSeriesAdminController,
    GuestBookingsController,
    BookingExtrasAdminController,
    CourtServicesAdminController,
    PriceBoardsAdminController,
    Pay2sWebhookController,
    SepayWebhookController,
    PayosWebhookController,
    PartnerPayosController,
    AdminPartnerPayosController,
    CorporateAdminController,
    CourtCoachPublicController,
    CourtCoachAdminController,
    CourtOpenMatchAdminController,
    CourtOpenMatchCustomerController,
    CourtCouponsController,
    GuestCourtCouponsController,
    CourtCouponsAdminController,
    CourtPromotionsAdminController,
    CourtReportsAdminController,
    CourtNotificationsController,
    CourtWaitlistController,
    CourtRatingsPublicController,
    CourtRatingsCustomerController,
    CourtRatingsAdminController,
    CourtInvoicesController,
    CourtInvoicesAdminController,
    CourtPackagesController,
    CourtPackagesAdminController,
    CourtPackageOrdersController,
    GuestPackageOrdersController,
    CourtEventsController,
    CourtPackageOrdersAdminController,
    CourtProofsController,
    GuestProofsController,
    CourtProofsAdminController,
    GuestCourtNotificationsController,
    CourtSettlementsAdminController,
    CourtSettlementsPartnerController,
  ],
  providers: [
    CourtDashboardService,
    CourtPackageOrdersService,
    CourtEventsService,
    { provide: APP_INTERCEPTOR, useClass: CourtEventsInterceptor },
    BookingsService,
    PartnerPortalService,
    CourtBlocksService,
    BookingExtrasService,
    BookingLifecycleService,
    BookingRemindersService,
    CourtWaitlistService,
    CourtRatingsService,
    CourtInvoicesService,
    CourtPackagesService,
    CourtProofsService,
    PriceBoardsService,
    PriceLogsService,
    BankTransferService,
    PayosService,
    CorporateService,
    CourtCoachService,
    CourtOpenMatchService,
    CourtCouponsService,
    BookingDiscountService,
    BookingSelfExtrasService,
    CourtPromotionsService,
    CourtReportsService,
    CourtSettlementsService,
  ],
  exports: [BookingsService],
})
export class BookingsModule {}
