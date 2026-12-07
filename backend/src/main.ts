import "reflect-metadata";
import { mkdirSync } from "node:fs";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import type { Env } from "./config/env.js";
import { storageDirsOf } from "./media/media.constants.js";

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
const config = app.get<ConfigService<Env, true>>(ConfigService);

app.useLogger(app.get(Logger));
app.use(helmet());
// Lấy IP thật của người dùng từ X-Forwarded-For chỉ khi request đi qua proxy tin cậy (vd Next.js),
// để giới hạn request theo IP không gộp mọi người dùng web vào IP của server Next.js
app.set("trust proxy", config.get("TRUST_PROXY", { infer: true }));
app.enableShutdownHooks();

// Dev: tự phục vụ ảnh công khai ở /media (production để web server media.365home.vn phục vụ thư mục public/).
// Cho phép trang ở domain khác (Next.js) hiện ảnh: helmet mặc định chặn bằng Cross-Origin-Resource-Policy.
const serveMedia =
  config.get("MEDIA_SERVE_STATIC", { infer: true }) ??
  config.get("NODE_ENV", { infer: true }) !== "production";
if (serveMedia) {
  const publicDir = storageDirsOf(config).public;
  mkdirSync(publicDir, { recursive: true });
  app.useStaticAssets(publicDir, {
    prefix: "/media/",
    index: false,
    dotfiles: "deny",
    setHeaders: (res) => res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"),
  });
}

const swagger =
  config.get("SWAGGER_ENABLED", { infer: true }) ??
  config.get("NODE_ENV", { infer: true }) !== "production";
if (swagger) {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("datgio.vn API")
      .setDescription("API nghiệp vụ datgio.vn. Đăng nhập lấy access token rồi gửi kèm Bearer.")
      .setVersion("0.1.0")
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup("docs", app, document);
}

await app.listen(config.get("PORT", { infer: true }));
