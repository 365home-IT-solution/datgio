import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { WorkerModule } from "./worker.module.js";

/** Điểm chạy tiến trình worker xử lý ảnh (xem worker.module.ts) */
const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
// Tắt êm khi PM2 / Docker gửi SIGTERM: BullMQ chờ job đang chạy xong rồi mới thoát
app.enableShutdownHooks();
app.get(Logger).log("Worker xử lý ảnh đã chạy, đang chờ job trong hàng đợi Redis");
