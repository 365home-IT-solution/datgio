import { Global, Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AuditLogController } from "./audit-log.controller.js";
import { AuditLogInterceptor } from "./audit-log.interceptor.js";
import { AuditLogService } from "./audit-log.service.js";

/** Nhật ký thao tác của quản trị: ghi tự động ở mọi route ghi, và API xem nhật ký */
@Global()
@Module({
  controllers: [AuditLogController],
  providers: [AuditLogService, { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor }],
  exports: [AuditLogService],
})
export class AuditModule {}
