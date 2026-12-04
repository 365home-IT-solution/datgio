import { Module } from "@nestjs/common";
import { BroadcastsAdminController } from "./broadcasts.controller.js";
import { BroadcastsService } from "./broadcasts.service.js";

/** Thông báo hàng loạt của admin (như NotificationFcm của 365sport) */
@Module({ controllers: [BroadcastsAdminController], providers: [BroadcastsService] })
export class BroadcastsModule {}
