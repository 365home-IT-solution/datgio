// Kiểm tra đồ thị phụ thuộc của API và worker sau khi build (CI chạy sau `npm run build`).
// Dùng chế độ `preview` của Nest: dựng và phân giải provider nhưng không tạo đối tượng, không chạy hook khởi động,
// nên không cần PostgreSQL hay Redis. Bắt các lỗi chỉ lộ lúc khởi động như
// "Nest can't resolve dependencies of X" (thiếu provider / export trong module).
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";

// Biến môi trường tối thiểu để qua bước kiểm tra cấu hình (giá trị giả, không kết nối đi đâu)
Object.assign(process.env, {
  NODE_ENV: "development",
  OTP_MODE: "dev",
  PORT: "4999",
  DATABASE_URL: "postgres://check:check@127.0.0.1:1/check",
  JWT_SECRET: "check-modules-access-secret-0123456789-abcdefghij",
  JWT_REFRESH_SECRET: "check-modules-refresh-secret-0123456789-abcdefgh",
  REDIS_URL: "redis://127.0.0.1:1",
});

const targets = [
  ["API", "../dist/app.module.js", "AppModule"],
  ["Worker", "../dist/worker.module.js", "WorkerModule"],
];

let failed = 0;
for (const [name, file, exportName] of targets) {
  try {
    const module = (await import(new URL(file, import.meta.url).href))[exportName];
    const app = await NestFactory.createApplicationContext(module, {
      preview: true,
      logger: false,
      abortOnError: false,
    });
    await app.close();
    console.log(`${name}: đồ thị phụ thuộc hợp lệ`);
  } catch (error) {
    failed++;
    console.error(`${name}: ${error instanceof Error ? error.message : error}`);
  }
}
process.exit(failed ? 1 : 0);
