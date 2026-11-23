/**
 * Tài khoản do backend NestJS trả về (khớp `CustomerProfile` / `StaffProfile` trong `backend/src/auth/`).
 * Dùng ở cả server (NextAuth) lẫn client (`useSession`), không bao giờ chứa token.
 */

/** Khách (bảng `customers`) */
export type CustomerUser = {
  id: string;
  kind: "customer";
  /** Dạng `0xxxxxxxxx` */
  phone: string;
  fullName: string | null;
  /** `YYYY-MM-DD` */
  dateOfBirth: string | null;
  hasPassword: boolean;
};

/** Admin / đối tác / nhân viên (bảng `users`) */
export type StaffUser = {
  id: string;
  kind: "admin" | "partner" | "staff";
  fullName: string | null;
  email: string | null;
  phone: string | null;
  partnerId: string | null;
  roles: string[];
};

export type AuthUser = CustomerUser | StaffUser;

export type AccountKind = AuthUser["kind"];

/** Kết quả đăng nhập / làm mới token của backend (chỉ dùng ở server, không gửi cho trình duyệt) */
export type BackendSession<U extends AuthUser = AuthUser> = {
  user: U;
  accessToken: string;
  /** Thời điểm access token hết hạn (ms) */
  accessTokenExpiresAt: number;
  refreshToken: string;
};
