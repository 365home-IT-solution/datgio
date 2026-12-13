import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import {
  PartnerSignupsAdminController,
  PartnerSignupsPublicController,
  PartnerSubscriptionController,
  PartnersAdminController,
  SubscriptionPlansAdminController,
} from "./partners.controller.js";
import {
  PartnerEscrowAdminController,
  PartnerRefundClaimsAdminController,
} from "./partner-escrow.controller.js";
import { PartnerEscrowService } from "./partner-escrow.service.js";
import {
  PartnerContractsAdminController,
  PartnerContractsPublicController,
} from "./partner-contracts.controller.js";
import { PartnerContractsService } from "./partner-contracts.service.js";
import { PartnersAdminService } from "./partners-admin.service.js";
import { PartnerSignupsService } from "./partner-signups.service.js";
import { PartnerSubscriptionsService } from "./partner-subscriptions.service.js";
import { SubscriptionLifecycleService } from "./subscription-lifecycle.service.js";
import { SubscriptionPlansService } from "./subscription-plans.service.js";

/** Đối tác đăng ký, admin duyệt, gói dịch vụ thuê bao (dùng thử, thanh toán, nhắc hạn, khoá khi hết hạn) */
@Module({
  imports: [MediaModule],
  controllers: [
    PartnerSignupsPublicController,
    PartnerSignupsAdminController,
    SubscriptionPlansAdminController,
    PartnerSubscriptionController,
    PartnersAdminController,
    PartnerContractsAdminController,
    PartnerContractsPublicController,
    PartnerEscrowAdminController,
    PartnerRefundClaimsAdminController,
  ],
  providers: [
    SubscriptionPlansService,
    PartnerSubscriptionsService,
    PartnerSignupsService,
    PartnersAdminService,
    PartnerContractsService,
    PartnerEscrowService,
    SubscriptionLifecycleService,
  ],
  exports: [PartnerSubscriptionsService],
})
export class PartnersModule {}
