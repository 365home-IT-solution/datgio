import { FundsAdminController, FundsCustomerController } from "./funds.controller.js";
import { FundsService } from "./funds.service.js";
import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import {
  TeamsAdminController,
  TeamsCustomerController,
  TeamsPublicController,
} from "./teams.controller.js";
import { TeamsService } from "./teams.service.js";
import {
  TournamentsAdminController,
  TournamentsCustomerController,
  TournamentsPublicController,
} from "./tournaments.controller.js";
import { TournamentsService } from "./tournaments.service.js";

/** Đội nhóm của khách (như Team của 365sport): vào bằng mã hoặc lời mời, duyệt thành viên, chat nhóm, admin tra soát */
@Module({
  imports: [MediaModule],
  controllers: [
    TeamsPublicController,
    TeamsCustomerController,
    TeamsAdminController,
    TournamentsPublicController,
    TournamentsCustomerController,
    TournamentsAdminController,
    FundsCustomerController,
    FundsAdminController,
  ],
  providers: [TeamsService, TournamentsService, FundsService],
  exports: [TeamsService],
})
export class TeamsModule {}
