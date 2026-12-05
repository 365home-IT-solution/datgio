import { Module } from "@nestjs/common";
import { CourtsModule } from "../courts/courts.module.js";
import { MediaModule } from "../media/media.module.js";
import {
  AppContentPublicController,
  AppPagesAdminController,
  BannersAdminController,
  PopupsAdminController,
} from "./app-content.controller.js";
import { AppContentService } from "./app-content.service.js";
import { AppPagesService } from "./app-pages.service.js";

/** Banner và popup của app/website (như BannerResource, ManagePopups của 365sport) */
@Module({
  imports: [MediaModule, CourtsModule],
  controllers: [
    AppContentPublicController,
    BannersAdminController,
    PopupsAdminController,
    AppPagesAdminController,
  ],
  providers: [AppContentService, AppPagesService],
})
export class AppContentModule {}
