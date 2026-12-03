"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { routes } from "@/constants/routes";
import { accountApi, type RedeemedCoupon } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export type RedeemResult = { ok: true; coupon: RedeemedCoupon } | { ok: false; message: string };

/** Đổi điểm thưởng lấy mã giảm giá riêng (như WalletController của 365sport) */
export async function redeemPoints(points: number): Promise<RedeemResult> {
  const parsed = z.number().int().min(1).max(1_000_000).safeParse(points);
  if (!parsed.success) return { ok: false, message: "Số điểm không hợp lệ." };
  try {
    const token = await getBackendAccessToken();
    if (!token) {
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    }
    const coupon = await accountApi.redeemPoints(token, parsed.data);
    revalidatePath(routes.account);
    return { ok: true, coupon };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}
