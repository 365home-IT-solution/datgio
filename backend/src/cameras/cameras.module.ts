import { Module } from "@nestjs/common";
import { CameraMediaController } from "./camera-media.controller.js";
import { CameraAlertPollingService } from "./camera-alert-polling.service.js";
import {
  CameraAlertsAdminController,
  CameraSettingsAdminController,
  CamerasAdminController,
} from "./cameras.controller.js";
import { PartnersModule } from "../partners/partners.module.js";
import { CamerasService } from "./cameras.service.js";

/** Camera an ninh của sân (như Camera, CameraAlert, CameraSetting của 365sport) */
@Module({
  imports: [PartnersModule],
  controllers: [
    CamerasAdminController,
    CameraSettingsAdminController,
    CameraAlertsAdminController,
    CameraMediaController,
  ],
  providers: [CamerasService, CameraAlertPollingService],
})
export class CamerasModule {}
