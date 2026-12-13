import { Module } from "@nestjs/common";
import {
  BookingNotificationsController,
  CommentsController,
  GuestCustomersController,
  ProvincesController,
  PublicPostCommentsController,
  WaitlistsController,
  WishlistsController,
} from "./insights.controller.js";
import { InsightsService } from "./insights.service.js";

/** Màn hình xem dữ liệu khách quan tâm và dữ liệu phụ: danh sách chờ, yêu thích, khách vãng lai, thông báo, bình luận, tỉnh thành */
@Module({
  controllers: [
    WaitlistsController,
    WishlistsController,
    GuestCustomersController,
    BookingNotificationsController,
    CommentsController,
    PublicPostCommentsController,
    ProvincesController,
  ],
  providers: [InsightsService],
})
export class InsightsModule {}
