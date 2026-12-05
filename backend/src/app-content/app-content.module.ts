import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import {
  AppContentPublicController,
  BannersAdminController,
  PopupsAdminController,
} from "./app-content.controller.js";
import { AppContentService } from "./app-content.service.js";

/** Banner và popup của app/website (như BannerResource, ManagePopups của 365sport) */
@Module({
  imports: [MediaModule],
  controllers: [AppContentPublicController, BannersAdminController, PopupsAdminController],
  providers: [AppContentService],
})
export class AppContentModule {}
