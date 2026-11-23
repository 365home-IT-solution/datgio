import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module.js";
import { IMAGE_QUEUE } from "./media.constants.js";
import { MediaController } from "./media.controller.js";
import { MediaService } from "./media.service.js";
import { PrivateFilesService } from "./private-files.service.js";

/** API ảnh (nhận file, đẩy job, hỏi trạng thái). Worker xử lý ảnh nằm ở `worker.module.ts`. */
@Module({
  imports: [QueueModule, BullModule.registerQueue({ name: IMAGE_QUEUE })],
  controllers: [MediaController],
  providers: [MediaService, PrivateFilesService],
  exports: [MediaService, PrivateFilesService],
})
export class MediaModule {}
