import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import { BranchesService } from "./branches.service.js";
import { CatalogService } from "./catalog.service.js";
import { OrdersService } from "./orders.service.js";
import { TodayService } from "./today.service.js";
import { RevenueService } from "./revenue.service.js";
import { RoomCalendarService } from "./room-calendar.service.js";
import { RoomsAdminController } from "./rooms.controller.js";
import { RoomsService } from "./rooms.service.js";

/** Quản lý phòng cho admin: loại phòng, tiện ích, chi nhánh, phòng */
@Module({
  imports: [MediaModule],
  controllers: [RoomsAdminController],
  providers: [
    CatalogService,
    BranchesService,
    RoomsService,
    RevenueService,
    RoomCalendarService,
    TodayService,
    OrdersService,
  ],
})
export class RoomsModule {}
