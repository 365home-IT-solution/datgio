import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { CustomersModule } from "../customers/customers.module.js";
import { AuthController } from "./auth.controller.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import { JwtStrategy } from "./jwt.strategy.js";
import { OtpService } from "./otp.service.js";
import { StaffAuthService } from "./staff-auth.service.js";
import { TokensService } from "./tokens.service.js";

@Module({
  // Khoá và hạn token truyền ở từng lần ký (TokensService), không đặt mặc định ở đây
  imports: [
    CustomersModule,
    PassportModule,
    JwtModule.register({ signOptions: { algorithm: "HS256" } }),
  ],
  controllers: [AuthController],
  providers: [CustomerAuthService, StaffAuthService, OtpService, TokensService, JwtStrategy],
})
export class AuthModule {}
