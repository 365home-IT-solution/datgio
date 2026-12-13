import { Global, Module } from "@nestjs/common";
import { DirectionsAdminController, DirectionsPublicController } from "./directions.controller.js";
import { DirectionsService } from "./directions.service.js";
import { SiteConfigController } from "./site-config.controller.js";
import { IntegrationSettingsController } from "./integration-settings.controller.js";
import { MailService } from "./mail.service.js";
import { IntegrationSettingsService } from "./integration-settings.service.js";

/** Cấu hình dịch vụ ngoài do admin nhập, dùng chung cho thanh toán, OTP và các kênh thông báo */
@Global()
@Module({
  controllers: [
    IntegrationSettingsController,
    DirectionsPublicController,
    DirectionsAdminController,
    SiteConfigController,
  ],
  providers: [IntegrationSettingsService, DirectionsService, MailService],
  exports: [IntegrationSettingsService, MailService],
})
export class IntegrationsModule {}
