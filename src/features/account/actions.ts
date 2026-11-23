"use server";

import { headers } from "next/headers";
import { normalizePhone } from "@/lib/phone";
import { backendAuth } from "@/services/backend/auth";
import { BackendError } from "@/services/backend/client";

export type OtpRequestResult =
  { ok: true; resendIn: number } | { ok: false; code: string; message: string };

/**
 * Gửi mã OTP qua Zalo (backend quyết định: chưa nối Zalo ZNS thì báo lỗi, `OTP_MODE=dev` chấp nhận mã
 * bất kỳ). Công khai, không cần đăng nhập; backend giới hạn theo số điện thoại và theo IP người dùng.
 */
export async function requestCustomerOtp(phoneInput: string): Promise<OtpRequestResult> {
  const phone = normalizePhone(String(phoneInput ?? ""));
  if (!phone) {
    return {
      ok: false,
      code: "invalid_phone",
      message: "Số điện thoại chưa đúng. Ví dụ: 0912 345 678",
    };
  }
  try {
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const { resendIn } = await backendAuth.requestOtp(phone, forwardedFor);
    return { ok: true, resendIn };
  } catch (error) {
    if (error instanceof BackendError) {
      return { ok: false, code: error.code, message: error.message };
    }
    throw error;
  }
}
