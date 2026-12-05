import { Global, Module } from "@nestjs/common";
import { IntegrationSettingsController } from "./integration-settings.controller.js";
import { IntegrationSettingsService } from "./integration-settings.service.js";

/** Cấu hình dịch vụ ngoài do admin nhập, dùng chung cho thanh toán, OTP và các kênh thông báo */
@Global()
@Module({
  controllers: [IntegrationSettingsController],
  providers: [IntegrationSettingsService],
  exports: [IntegrationSettingsService],
})
export class IntegrationsModule {}
