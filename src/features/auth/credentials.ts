/**
 * Lỗi đăng nhập truyền từ `authorize` (server) về `signIn()` (trình duyệt). NextAuth v4 chỉ chuyển
 * được một chuỗi (`error.message`), nên gói thành JSON. Dùng ở cả hai phía, không chứa bí mật.
 */
export type SignInFailure = {
  code: string;
  message: string;
  /** Số mới đã xác minh OTP: mã đăng ký tạm cho bước hoàn tất đăng ký */
  registrationToken?: string;
};

const FALLBACK: SignInFailure = {
  code: "unknown",
  message: "Đăng nhập chưa thành công. Vui lòng thử lại.",
};

export function encodeSignInFailure(failure: SignInFailure): string {
  return JSON.stringify(failure);
}

export function decodeSignInFailure(value: string | null | undefined): SignInFailure {
  if (!value) return FALLBACK;
  try {
    const parsed = JSON.parse(value) as Partial<SignInFailure>;
    if (typeof parsed.code === "string" && typeof parsed.message === "string") {
      return {
        code: parsed.code,
        message: parsed.message,
        registrationToken:
          typeof parsed.registrationToken === "string" ? parsed.registrationToken : undefined,
      };
    }
  } catch {
    // Lỗi do NextAuth tự đặt (vd "CredentialsSignin"): dùng thông báo chung
  }
  return FALLBACK;
}

/** Tên provider Credentials của NextAuth (`signIn(BACKEND_PROVIDER, ...)`) */
export const BACKEND_PROVIDER = "backend";

/**
 * Dữ liệu gửi kèm `signIn(BACKEND_PROVIDER, ...)`, phân theo `flow`:
 * - `otp`: khách nhập mã OTP (số mới thì lỗi `registration_required` kèm `registrationToken`);
 * - `register`: khách hoàn tất đăng ký số mới;
 * - `password`: khách đăng nhập bằng số điện thoại + mật khẩu;
 * - `staff`: admin / đối tác đăng nhập bảng `users`, `kind` là loại tài khoản trang đó chấp nhận.
 */
export type BackendCredentials =
  | { flow: "otp"; phone: string; code: string }
  | {
      flow: "register";
      registrationToken: string;
      fullName: string;
      dateOfBirth: string;
      password?: string;
      /** Mã giới thiệu của bạn bè (không bắt buộc) */
      referralCode?: string;
    }
  | { flow: "password"; phone: string; password: string }
  | { flow: "staff"; login: string; password: string; kind: "admin" | "partner" };
