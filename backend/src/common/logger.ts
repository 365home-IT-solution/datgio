import { LoggerModule } from "nestjs-pino";

const production = process.env.NODE_ENV === "production";

/** Nơi Nest in các dòng khởi động liệt kê module và route */
const QUIET_CONTEXTS = new Set(["InstanceLoader", "RoutesResolver", "RouterExplorer"]);

/**
 * Log pino dùng chung cho API và worker: không ghi token, cookie. Mỗi request chỉ một dòng
 * (`GET /admin/branches 200 2ms`), không in cả khối header; request lỗi vẫn kèm lý do và chi tiết lỗi (`err`).
 * Kiểm tra sống (`/health`) bị gọi liên tục nên không ghi.
 */
export const loggerModule = () =>
  LoggerModule.forRoot({
    pinoHttp: {
      level: production ? "info" : "debug",
      redact: ["req.headers.authorization", "req.headers.cookie"],
      autoLogging: { ignore: (req) => (req.url ?? "").startsWith("/health") },
      // 4xx là cảnh báo, 5xx và lỗi là error (mặc định đều ở mức info nên không nổi bật)
      customLogLevel: (_req, res, error) =>
        error || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      hooks: {
        // Bỏ log khởi động của Nest liệt kê từng route (~100 dòng mỗi lần chạy lại)
        logMethod(args, method) {
          const context = (args[0] as { context?: string } | undefined)?.context;
          if (context && QUIET_CONTEXTS.has(context)) return;
          return method.apply(this, args);
        },
      },
      customSuccessMessage: (req, res, responseTime) =>
        `${req.method} ${req.url} ${res.statusCode} ${Math.round(responseTime)}ms`,
      customErrorMessage: (req, res, error) =>
        `${req.method} ${req.url} ${res.statusCode} ${error.message}`,
      transport: production
        ? undefined
        : {
            target: "pino-pretty",
            options: {
              singleLine: true,
              translateTime: "HH:MM:ss",
              // req, res và responseTime đã nằm trong dòng tin nhắn nên không in lại
              ignore: "pid,hostname,req,res,responseTime",
            },
          },
    },
  });
