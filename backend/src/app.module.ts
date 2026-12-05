import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { TerminusModule } from "@nestjs/terminus";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AccessModule } from "./access/access.module.js";
import { PermissionsGuard } from "./access/permissions.guard.js";
import { AuditModule } from "./audit/audit.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { AppContentModule } from "./app-content/app-content.module.js";
import { AppNoticesModule } from "./app-notices/app-notices.module.js";
import { BookingsModule } from "./bookings/bookings.module.js";
import { BroadcastsModule } from "./broadcasts/broadcasts.module.js";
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
import { RoomsModule } from "./rooms/rooms.module.js";

@Module({
  imports: [
    // Đọc backend/.env (dev) + biến môi trường; sai thì dừng ngay khi khởi động
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    loggerModule(),
    // Giới hạn chung theo IP: 120 request / phút (route đăng nhập chặt hơn, xem AuthController)
    // Trang admin (Next.js) gọi backend từ một địa chỉ duy nhất nên mọi lượt xem trang và hỏi trạng thái ảnh cộng dồn
    // vào một IP: nới lên 300 / phút (route đăng nhập chặt hơn, xem AuthController)
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    TerminusModule,
    PrismaModule,
    AccessModule,
    IntegrationsModule,
    AuthModule,
    AuditModule,
    RoomsModule,
    CourtsModule,
    BookingsModule,
    CustomersModule,
    TeamsModule,
    CamerasModule,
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
    // Đối tác hết hạn gói dịch vụ chỉ còn trang gói để gia hạn (402)
    { provide: APP_GUARD, useClass: SubscriptionGuard },
  ],
})
export class AppModule {}
