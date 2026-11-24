import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { loggerModule } from "./common/logger.js";
import { validateEnv } from "./config/env.js";
import { ImageProcessor } from "./media/image.processor.js";
import { IMAGE_QUEUE } from "./media/media.constants.js";
import { MediaCleanupService } from "./media/media-cleanup.service.js";
import { MediaService } from "./media/media.service.js";
import { PrismaModule } from "./prisma/prisma.service.js";
import { QueueModule } from "./queue/queue.module.js";

/**
 * Tiến trình worker (`npm run start:worker`): chỉ lắng nghe hàng đợi Redis và xử lý ảnh, không mở cổng
 * HTTP. Chạy song song với API (vd hai tiến trình PM2 `365home-api`, `365home-worker`); tải lớn thì
 * chuyển sang VPS khác, trỏ chung Redis, database và ổ lưu trữ.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    loggerModule(),
    PrismaModule,
    QueueModule,
    BullModule.registerQueue({ name: IMAGE_QUEUE }),
  ],
  providers: [ImageProcessor, MediaService, MediaCleanupService],
})
export class WorkerModule {}
