import { PartnersModule } from "../partners/partners.module.js";
import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import {
  BankAccountsAdminController,
  PartnerBankAccountController,
} from "./bank-accounts.controller.js";
import { BankAccountsService } from "./bank-accounts.service.js";
import { CourtCatalogService } from "./court-catalog.service.js";
import { CourtsAdminController, CourtsPublicController } from "./courts.controller.js";
import { CourtsService } from "./courts.service.js";
import { PriceLogsService } from "./price-logs.service.js";
import { PriceTemplatesService } from "./price-templates.service.js";
import { AdminPromotionsController, PublicCourtsController } from "./public-courts.controller.js";
import { PublicCourtsService } from "./public-courts.service.js";

/** Quản lý sân thể thao cho admin: danh mục môn, tiện ích, dịch vụ, sân */
@Module({
  imports: [MediaModule, PartnersModule],
  controllers: [
    CourtsAdminController,
    CourtsPublicController,
    PublicCourtsController,
    AdminPromotionsController,
    BankAccountsAdminController,
    PartnerBankAccountController,
  ],
  providers: [
    CourtCatalogService,
    CourtsService,
    PriceLogsService,
    PriceTemplatesService,
    PublicCourtsService,
    BankAccountsService,
  ],
  exports: [CourtsService],
})
export class CourtsModule {}
