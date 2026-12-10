import { Global, Injectable, Module, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import type { Env } from "../config/env.js";
import { PrismaClient } from "../generated/prisma/client.js";

/**
 * Prisma Client (model sinh từ database qua `npm run db:pull`, cấu trúc do Prisma Migrate quản lý)
 * kết nối qua adapter `pg` (Prisma 7 bắt buộc driver adapter). Một kết nối cho cả ứng dụng, đóng khi tắt server.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    const schema = config.get("DATABASE_SCHEMA", { infer: true });
    super({
      adapter: new PrismaPg(
        {
          connectionString: config.get("DATABASE_URL", { infer: true }),
          // Adapter chỉ ghi schema vào truy vấn do Prisma sinh; SQL thô ($queryRaw) tên bảng không kèm schema nên
          // phải theo search_path của kết nối, nếu không báo `relation ... does not exist` khi schema khác `public`.
          // TimeZone=UTC: adapter đọc cột timestamptz bỏ qua phần lệch múi giờ, nên database có múi giờ mặc định khác UTC
          // (vd Asia/Bangkok) làm mọi thời điểm đọc ra lệch (+7 giờ) và các mốc như giới hạn "20 giây giữa hai đơn" sai.
          // Mọi cột thời gian là timestamptz nên đổi múi giờ phiên không đổi dữ liệu đã lưu.
          options: `-c search_path="${schema}" -c TimeZone=UTC`,
        },
        { schema },
      ),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
