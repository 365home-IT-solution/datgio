import { Module } from "@nestjs/common";
import { CameraAlertPollingService } from "./camera-alert-polling.service.js";
import {
  CameraAlertsAdminController,
  CameraSettingsAdminController,
  CamerasAdminController,
} from "./cameras.controller.js";
import { CamerasService } from "./cameras.service.js";

/** Camera an ninh của sân (như Camera, CameraAlert, CameraSetting của 365sport) */
@Module({
  controllers: [CamerasAdminController, CameraSettingsAdminController, CameraAlertsAdminController],
  providers: [CamerasService, CameraAlertPollingService],
})
export class CamerasModule {}
