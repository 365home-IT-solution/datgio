import { defineConfig } from "prisma/config";

// Nạp backend/.env khi chạy lệnh Prisma trên máy (production đặt biến môi trường trực tiếp)
try {
  process.loadEnvFile();
} catch {
  // Không có file .env: dùng biến môi trường sẵn có
}

/**
 * Cấu trúc database do Prisma Migrate quản lý (`prisma/migrations/`). Mốc `0_init` là schema 365home v3;
 * mỗi thay đổi sau đó là một migration SQL. `prisma/schema.prisma` khớp database bằng `npm run db:pull`.
 * Xem "Database và migration" trong backend/README.md.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
