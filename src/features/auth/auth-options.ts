import "server-only";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { env } from "@/config/env";
import { routes } from "@/constants/routes";
import { backendAuth } from "@/services/backend/auth";
import { BackendError } from "@/services/backend/client";
import type { BackendSession } from "@/types/auth";
import { sharedRefresh } from "./shared-refresh";
import {
  BACKEND_PROVIDER,
  encodeSignInFailure,
  type BackendCredentials,
  type SignInFailure,
} from "./credentials";

/** Bằng hạn refresh token của backend (30 ngày) */
const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
/** Làm mới access token sớm hơn hạn 1 phút để request đang gửi không bị 401 */
const REFRESH_MARGIN_MS = 60_000;

const STAFF_KIND_ERRORS = {
  admin: "Tài khoản này không có quyền quản trị.",
  partner: "Tài khoản này không phải tài khoản đối tác.",
} as const;

/** Backend từ chối hẳn (4xx), khác lỗi tạm thời (429 quá nhiều lần thử, 5xx, mất kết nối) */
const isRejection = (status: number) => status >= 400 && status < 500 && status !== 429;

const failure = (value: SignInFailure) => new Error(encodeSignInFailure(value));

const field = (credentials: Record<string, string> | undefined, name: string) =>
  credentials?.[name]?.trim() ?? "";

/** Đọc dữ liệu form gửi lên (`Record<string, string>` do NextAuth chuyển) thành `BackendCredentials` */
function parseCredentials(
  credentials: Record<string, string> | undefined,
): BackendCredentials | null {
  const password = credentials?.password ?? "";
  switch (field(credentials, "flow")) {
    case "otp":
      return { flow: "otp", phone: field(credentials, "phone"), code: field(credentials, "code") };
    case "register":
      return {
        flow: "register",
        registrationToken: field(credentials, "registrationToken"),
        fullName: field(credentials, "fullName"),
        dateOfBirth: field(credentials, "dateOfBirth"),
        password: password || undefined,
        referralCode: field(credentials, "referralCode") || undefined,
      };
    case "password":
      return { flow: "password", phone: field(credentials, "phone"), password };
    case "staff": {
      const kind = field(credentials, "kind");
      if (kind !== "admin" && kind !== "partner") return null;
      return { flow: "staff", login: field(credentials, "login"), password, kind };
    }
    default:
      return null;
  }
}

async function signInWithBackend(
  input: BackendCredentials,
  forwardedFor: string | null,
): Promise<BackendSession> {
  switch (input.flow) {
    case "otp": {
      const result = await backendAuth.verifyOtp(input.phone, input.code, forwardedFor);
      if (result.status === "new") {
        throw failure({
          code: "registration_required",
          message: "Số điện thoại chưa có tài khoản.",
          registrationToken: result.registrationToken,
        });
      }
      const { user, accessToken, accessTokenExpiresAt, refreshToken } = result;
      return { user, accessToken, accessTokenExpiresAt, refreshToken };
    }
    case "register": {
      const { registrationToken, fullName, dateOfBirth, password, referralCode } = input;
      return backendAuth.register(
        { registrationToken, fullName, dateOfBirth, password, referralCode },
        forwardedFor,
      );
    }
    case "password":
      return backendAuth.customerLogin(input.phone, input.password, forwardedFor);
    case "staff": {
      const session = await backendAuth.staffLogin(input.login, input.password, forwardedFor);
      // Mỗi trang đăng nhập chỉ nhận đúng loại tài khoản của nó (admin không vào khu đối tác và ngược lại)
      if (session.user.kind !== input.kind) {
        throw failure({ code: "wrong_account_kind", message: STAFF_KIND_ERRORS[input.kind] });
      }
      return session;
    }
  }
}

/**
 * NextAuth (v4, phiên JWT): cookie httpOnly mã hoá bằng `NEXTAUTH_SECRET` giữ access token và refresh
 * token do backend cấp. Trình duyệt chỉ thấy `session.account` (thông tin tài khoản), không thấy token.
 */
export const authOptions: NextAuthOptions = {
  secret: env.authSecret || undefined,
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  pages: { signIn: routes.login },
  providers: [
    CredentialsProvider({
      id: BACKEND_PROVIDER,
      name: "datgio.vn",
      credentials: {},
      async authorize(credentials, request) {
        const input = parseCredentials(credentials as Record<string, string> | undefined);
        if (!input) throw failure({ code: "invalid_request", message: "Yêu cầu không hợp lệ." });
        const forwarded = request.headers?.["x-forwarded-for"];
        try {
          const session = await signInWithBackend(
            input,
            typeof forwarded === "string" ? forwarded : null,
          );
          return { id: session.user.id, backend: session };
        } catch (error) {
          if (error instanceof BackendError) {
            throw failure({ code: error.code, message: error.message });
          }
          throw error;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.backend) {
        const { user: account, accessToken, accessTokenExpiresAt, refreshToken } = user.backend;
        return { sub: account.id, account, accessToken, accessTokenExpiresAt, refreshToken };
      }
      if (!token.refreshToken || !token.accessTokenExpiresAt) return token;
      if (Date.now() < token.accessTokenExpiresAt - REFRESH_MARGIN_MS) return token;

      try {
        const next = await sharedRefresh(token.refreshToken);
        return {
          sub: next.user.id,
          account: next.user,
          accessToken: next.accessToken,
          accessTokenExpiresAt: next.accessTokenExpiresAt,
          refreshToken: next.refreshToken,
        };
      } catch (error) {
        // Backend từ chối (refresh token hết hạn 401, tài khoản bị khoá 403, bị xoá...): ném lỗi để NextAuth
        // xoá cookie (đăng xuất). Lỗi tạm thời (mất kết nối, 5xx, 429) thì giữ phiên, lần sau thử lại.
        if (error instanceof BackendError && isRejection(error.status)) throw error;
        return token;
      }
    },
    session({ session, token }) {
      return { expires: session.expires, account: token.account };
    },
  },
};
