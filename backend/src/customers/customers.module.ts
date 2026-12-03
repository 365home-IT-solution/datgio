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

/** Quản lý khách hàng cho admin: danh sách, hồ sơ, khoá tài khoản, hạng thành viên và điểm thưởng */
@Module({
  controllers: [
    CustomersAdminController,
    MembershipTiersAdminController,
    CustomerLoyaltyAdminController,
    CustomerLoyaltyController,
  ],
  providers: [CustomersService, MembershipService, LoyaltyService],
  exports: [MembershipService, LoyaltyService],
})
export class CustomersModule {}
