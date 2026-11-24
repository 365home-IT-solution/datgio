import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module.js";
import { IMAGE_QUEUE } from "./media.constants.js";
import { MediaController } from "./media.controller.js";
import { MediaCleanupService } from "./media-cleanup.service.js";
import { MediaFoldersService } from "./media-folders.service.js";
import { MediaService } from "./media.service.js";
import { MediaVariantsService } from "./media-variants.service.js";
import { PrivateFilesService } from "./private-files.service.js";

/**
 * API ảnh (nhận file, đẩy job, hỏi trạng thái, thư mục lồng nhau, thùng rác, cỡ ảnh). Worker xử lý ảnh nằm ở
 * `worker.module.ts`. `MediaCleanupService` có mặt ở cả API (nút "chạy dọn rác") lẫn worker (chạy theo lịch);
 * việc đặt lịch là `upsertJobScheduler` nên đăng ký hai nơi vẫn chỉ có một lịch.
 */
@Module({
  imports: [QueueModule, BullModule.registerQueue({ name: IMAGE_QUEUE })],
  controllers: [MediaController],
  providers: [
    MediaService,
    PrivateFilesService,
    MediaCleanupService,
    MediaFoldersService,
    MediaVariantsService,
  ],
  // PrivateFilesService: ảnh CCCD của booking (OrdersService, phần đặt phòng)
  exports: [MediaService, PrivateFilesService],
})
export class MediaModule {}
