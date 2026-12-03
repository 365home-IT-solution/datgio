"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routes } from "@/constants/routes";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { accountApi, type MyProfile } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export type ProfileResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

async function run<T>(work: (token: string) => Promise<T>): Promise<ProfileResult<T>> {
  try {
    const token = await getBackendAccessToken();
    if (!token) return { ok: false, message: NEED_LOGIN };
    return { ok: true, data: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

const profileInput = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên.").max(255),
  dateOfBirth: z.iso.date("Ngày sinh chưa đúng."),
});

/** Cập nhật tên và ngày sinh (như `ZaloOtpController::update` của 365sport) */
export async function updateProfile(input: unknown): Promise<ProfileResult<MyProfile>> {
  const body = profileInput.safeParse(input);
  if (!body.success) {
    return { ok: false, message: body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
  }
  const result = await run((token) => accountApi.updateProfile(token, body.data));
  if (result.ok) revalidatePath(routes.account);
  return result;
}

const passwordInput = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(200),
});

/** Đổi mật khẩu; khách chưa có mật khẩu thì đặt lần đầu */
export async function changePassword(input: unknown): Promise<ProfileResult> {
  const body = passwordInput.safeParse(input);
  if (!body.success) {
    return { ok: false, message: body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
  }
  const result = await run((token) => accountApi.changePassword(token, body.data));
  if (result.ok) revalidatePath(routes.account);
  return result.ok ? { ok: true, data: null } : result;
}

/** Tự vô hiệu hoá tài khoản; nơi gọi đăng xuất sau khi thành công */
export async function deactivateAccount(): Promise<ProfileResult> {
  const result = await run((token) => accountApi.deactivate(token));
  return result.ok ? { ok: true, data: null } : result;
}

/** Tự xoá tài khoản (xoá mềm); nơi gọi đăng xuất sau khi thành công */
export async function deleteAccount(): Promise<ProfileResult> {
  const result = await run((token) => accountApi.deleteAccount(token));
  return result.ok ? { ok: true, data: null } : result;
}
