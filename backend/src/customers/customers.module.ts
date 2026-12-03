import { Module } from "@nestjs/common";
import { CustomersAdminController } from "./customers.controller.js";
import { CustomersService } from "./customers.service.js";
import {
  CustomerLoyaltyAdminController,
  CustomerLoyaltyController,
  MembershipTiersAdminController,
} from "./membership.controller.js";
import { LoyaltyService } from "./loyalty.service.js";
import { MembershipService } from "./membership.service.js";
import { ReferralAdminController, ReferralCustomerController } from "./referral.controller.js";
import { ReferralService } from "./referral.service.js";

/** Quản lý khách hàng cho admin: danh sách, hồ sơ, khoá tài khoản, hạng thành viên và điểm thưởng */
@Module({
  controllers: [
    CustomersAdminController,
    MembershipTiersAdminController,
    CustomerLoyaltyAdminController,
    CustomerLoyaltyController,
    ReferralAdminController,
    ReferralCustomerController,
  ],
  providers: [CustomersService, MembershipService, LoyaltyService, ReferralService],
  exports: [MembershipService, LoyaltyService, ReferralService],
})
export class CustomersModule {}
