import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { TerminusModule } from "@nestjs/terminus";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AccessModule } from "./access/access.module.js";
import { CourtScopeGuard } from "./access/court-scope.guard.js";
import { courtScopeStorage } from "./access/court-scope.js";
import { PermissionsGuard } from "./access/permissions.guard.js";
import { AuditModule } from "./audit/audit.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { SiteLayoutModule } from "./site-layout/site-layout.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { AppContentModule } from "./app-content/app-content.module.js";
import { AppNoticesModule } from "./app-notices/app-notices.module.js";
import { BookingsModule } from "./bookings/bookings.module.js";
import { BroadcastsModule } from "./broadcasts/broadcasts.module.js";
import { InsightsModule } from "./insights/insights.module.js";
import { CamerasModule } from "./cameras/cameras.module.js";
import { JwtAuthGuard, KindsGuard } from "./common/access.js";
import { loggerModule } from "./common/logger.js";
import { validateEnv } from "./config/env.js";
import { CourtsModule } from "./courts/courts.module.js";
import { CustomersModule } from "./customers/customers.module.js";
import { TeamsModule } from "./teams/teams.module.js";
import { ChatModule } from "./chat/chat.module.js";
import { CmsModule } from "./cms/cms.module.js";
import { WarehouseModule } from "./warehouse/warehouse.module.js";
import { PartnersModule } from "./partners/partners.module.js";
import { SubscriptionGuard } from "./partners/subscription.guard.js";
import { HealthController } from "./health.controller.js";
import { MediaModule } from "./media/media.module.js";
import { IntegrationsModule } from "./integrations/integrations.module.js";
import { PrismaModule } from "./prisma/prisma.service.js";
import { OverviewModule } from "./overview/overview.module.js";

@Module({
  imports: [
    // Đọc backend/.env (dev) + biến môi trường; sai thì dừng ngay khi khởi động
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    loggerModule(),
    // Giới hạn chung theo IP. Web (Next.js) gọi backend từ một địa chỉ duy nhất nên mọi lượt xem trang của MỌI người dùng
    // (khách, đối tác, admin, kèm các lệnh hỏi quyền và làm mới trạng thái) cộng dồn vào một IP: 300 / phút đã bị vượt khi
    // vài người cùng duyệt (trang trả lỗi 429), nên nới lên 1200 / phút. Route đăng nhập, OTP, đặt sân chặt hơn nhiều bằng
    // `@Throttle` riêng (xem AuthController) nên việc nới này không mở thêm đường dò mật khẩu.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1200 }]),
    TerminusModule,
    PrismaModule,
    AccessModule,
    IntegrationsModule,
    AuthModule,
    AuditModule,
    NotificationsModule,
    SiteLayoutModule,
    OverviewModule,
    CourtsModule,
    BookingsModule,
    CustomersModule,
    TeamsModule,
    CamerasModule,
    InsightsModule,
    BroadcastsModule,
    AppNoticesModule,
    AppContentModule,
    WarehouseModule,
    CmsModule,
    ChatModule,
    PartnersModule,
    MediaModule,
  ],
  controllers: [HealthController],
  providers: [
    // Thứ tự: giới hạn request → xác thực JWT (trừ @Public) → kiểm tra loại tài khoản (@Kinds)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: KindsGuard },
    // Admin có vai trò hạn chế chỉ vào được mô-đun đã được gán quyền
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Nhân viên bị giới hạn cơ sở: điền phạm vi dữ liệu và chặn truy cập ngoài phạm vi
    { provide: APP_GUARD, useClass: CourtScopeGuard },
    // Đối tác hết hạn gói dịch vụ chỉ còn trang gói để gia hạn (402)
    { provide: APP_GUARD, useClass: SubscriptionGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Mỗi request có ô lưu phạm vi riêng; guard điền, service đọc
    consumer
      .apply((_req: unknown, _res: unknown, next: () => void) =>
        courtScopeStorage.run({ courtIds: null, ownOnly: null }, next),
      )
      .forRoutes("*");
  }
}
