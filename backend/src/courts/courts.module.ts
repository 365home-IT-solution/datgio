import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import { CourtCatalogService } from "./court-catalog.service.js";
import { CourtsAdminController } from "./courts.controller.js";
import { CourtsService } from "./courts.service.js";

/** Quản lý sân thể thao cho admin: danh mục môn, tiện ích, dịch vụ, sân */
@Module({
  imports: [MediaModule],
  controllers: [CourtsAdminController],
  providers: [CourtCatalogService, CourtsService],
})
export class CourtsModule {}
