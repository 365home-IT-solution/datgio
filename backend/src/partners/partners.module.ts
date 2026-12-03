import { Module } from "@nestjs/common";
import {
  PartnerSignupsAdminController,
  PartnerSignupsPublicController,
  PartnerSubscriptionController,
  SubscriptionPlansAdminController,
} from "./partners.controller.js";
import { PartnerSignupsService } from "./partner-signups.service.js";
import { PartnerSubscriptionsService } from "./partner-subscriptions.service.js";
import { SubscriptionLifecycleService } from "./subscription-lifecycle.service.js";
import { SubscriptionPlansService } from "./subscription-plans.service.js";

/** Đối tác đăng ký, admin duyệt, gói dịch vụ thuê bao (dùng thử, thanh toán, nhắc hạn, khoá khi hết hạn) */
@Module({
  controllers: [
    PartnerSignupsPublicController,
    PartnerSignupsAdminController,
    SubscriptionPlansAdminController,
    PartnerSubscriptionController,
  ],
  providers: [
    SubscriptionPlansService,
    PartnerSubscriptionsService,
    PartnerSignupsService,
    SubscriptionLifecycleService,
  ],
  exports: [PartnerSubscriptionsService],
})
export class PartnersModule {}
