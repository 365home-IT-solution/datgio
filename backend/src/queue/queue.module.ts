import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";
import type { Env } from "../config/env.js";

/**
 * Kết nối Redis cho mọi hàng đợi BullMQ, dùng chung bởi API (đẩy job) và worker (xử lý job).
 * Backend chạy ESM nên BullMQ cần nhận sẵn một kết nối ioredis (không tự nạp ioredis được).
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        // Worker chờ lệnh chặn (blocking) nên không giới hạn số lần thử lại mỗi lệnh
        connection: new Redis(config.get("REDIS_URL", { infer: true }), {
          maxRetriesPerRequest: null,
        }),
        prefix: "365home",
      }),
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
