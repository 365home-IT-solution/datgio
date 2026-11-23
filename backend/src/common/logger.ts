import { LoggerModule } from "nestjs-pino";

const production = process.env.NODE_ENV === "production";

/** Log pino dùng chung cho API và worker: không ghi token, cookie; dev in gọn một dòng */
export const loggerModule = () =>
  LoggerModule.forRoot({
    pinoHttp: {
      level: production ? "info" : "debug",
      redact: ["req.headers.authorization", "req.headers.cookie"],
      transport: production ? undefined : { target: "pino-pretty", options: { singleLine: true } },
    },
  });
