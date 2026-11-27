import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import { CourtCatalogService } from "./court-catalog.service.js";
import { CourtsAdminController, CourtsPublicController } from "./courts.controller.js";
import { CourtsService } from "./courts.service.js";
import { PriceLogsService } from "./price-logs.service.js";
import { PriceTemplatesService } from "./price-templates.service.js";

/** Quản lý sân thể thao cho admin: danh mục môn, tiện ích, dịch vụ, sân */
@Module({
  imports: [MediaModule],
  controllers: [CourtsAdminController, CourtsPublicController],
  providers: [CourtCatalogService, CourtsService, PriceLogsService, PriceTemplatesService],
})
export class CourtsModule {}
