import { Module } from "@nestjs/common";
import { AppNoticesAdminController, AppNoticesPublicController } from "./app-notices.controller.js";
import { AppNoticesService } from "./app-notices.service.js";

/** Thông báo nội dung vào ứng dụng (như AskUser của 365sport) */
@Module({
  controllers: [AppNoticesPublicController, AppNoticesAdminController],
  providers: [AppNoticesService],
})
export class AppNoticesModule {}
