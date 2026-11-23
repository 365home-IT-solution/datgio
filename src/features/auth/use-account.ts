"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import type { AuthUser, CustomerUser, StaffUser } from "@/types/auth";
import {
  BACKEND_PROVIDER,
  decodeSignInFailure,
  type BackendCredentials,
  type SignInFailure,
} from "./credentials";

export type SignInResult = { ok: true } | { ok: false; failure: SignInFailure };

/** Đăng nhập qua backend (NextAuth Credentials), không chuyển trang; phiên tự cập nhật khi thành công */
export async function signInWithBackend(credentials: BackendCredentials): Promise<SignInResult> {
  try {
    const result = await signIn(BACKEND_PROVIDER, { ...credentials, redirect: false });
    if (result?.ok && !result.error) return { ok: true };
    return { ok: false, failure: decodeSignInFailure(result?.error) };
  } catch {
    return { ok: false, failure: decodeSignInFailure(null) };
  }
}

/** Đăng xuất (xoá cookie phiên), ở lại trang hiện tại trừ khi truyền `callbackUrl` */
export function signOutAccount(callbackUrl?: string) {
  return callbackUrl ? signOut({ callbackUrl }) : signOut({ redirect: false });
}

/** Phiên hiện tại: `ready` = đã đọc xong phiên từ server (trước đó hiện khung chờ) */
export function useAccount(): { ready: boolean; account: AuthUser | null } {
  const { data, status } = useSession();
  return { ready: status !== "loading", account: data?.account ?? null };
}

/** Khách đang đăng nhập; tài khoản nhân viên không tính là khách */
export function useCustomer(): { ready: boolean; customer: CustomerUser | null } {
  const { ready, account } = useAccount();
  return { ready, customer: account?.kind === "customer" ? account : null };
}

/** Tên hiển thị của tài khoản đối tác: số điện thoại, không có thì email */
export function partnerLabel(partner: StaffUser): string {
  return partner.phone ?? partner.email ?? partner.fullName ?? "";
}

/** Đối tác đang đăng nhập (`kind = partner`) */
export function usePartnerAccount(): { ready: boolean; partner: StaffUser | null } {
  const { ready, account } = useAccount();
  return { ready, partner: account?.kind === "partner" ? account : null };
}
