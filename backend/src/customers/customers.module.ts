import { Module } from "@nestjs/common";
import { CustomersAdminController } from "./customers.controller.js";
import { CustomersService } from "./customers.service.js";

/** Quản lý khách hàng cho admin: danh sách, hồ sơ, khoá tài khoản, chặn theo chi nhánh */
@Module({
  controllers: [CustomersAdminController],
  providers: [CustomersService],
})
export class CustomersModule {}
