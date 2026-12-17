import { Module } from "@nestjs/common";
import { SiteLayoutAdminController, SiteLayoutPublicController } from "./site-layout.controller.js";
import { SiteLayoutService } from "./site-layout.service.js";

/** Bố cục trang chủ website do admin cấu hình */
@Module({
  controllers: [SiteLayoutPublicController, SiteLayoutAdminController],
  providers: [SiteLayoutService],
})
export class SiteLayoutModule {}
