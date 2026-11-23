import type { AuthUser, BackendSession } from "@/types/auth";

/** Bổ sung kiểu cho NextAuth (`src/features/auth/auth-options.ts`) */
declare module "next-auth" {
  interface Session {
    /** Tài khoản đang đăng nhập; không có = khách chưa đăng nhập */
    account?: AuthUser;
  }

  interface User {
    /** Kết quả đăng nhập backend, chỉ có trong lượt `authorize` → callback `jwt` */
    backend?: BackendSession;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    account?: AuthUser;
    accessToken?: string;
    accessTokenExpiresAt?: number;
    refreshToken?: string;
  }
}
