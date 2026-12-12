"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { BackendError } from "@/services/backend/client";
import { partnerSubscriptionApi } from "@/services/backend/partner-subscription";
import type { PartnerSubscriptionInfo, SubscriptionPayment } from "@/types/admin";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

async function run<T>(work: (token: string) => Promise<T>): Promise<Result<T>> {
  try {
    const token = await getBackendAccessToken();
    if (!token) {
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    }
    return { ok: true, data: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Gói hiện tại, các gói đang bán và giao dịch gần đây của đối tác đang đăng nhập */
export async function loadSubscription(): Promise<Result<PartnerSubscriptionInfo>> {
  return run((token) => partnerSubscriptionApi.mine(token));
}

const checkoutInput = z.object({
  planId: z.number().int().positive(),
  periods: z
    .number()
    .int()
    .refine((n) => [1, 3, 6, 9, 12].includes(n)),
});

/** Tạo giao dịch trả phí gói (đang có giao dịch chờ cùng gói thì dùng lại), trả mã chuyển khoản VietQR */
export async function checkoutSubscription(
  planId: number,
  periods: number,
): Promise<Result<SubscriptionPayment>> {
  return run((token) =>
    partnerSubscriptionApi.checkout(token, checkoutInput.parse({ planId, periods })),
  );
}

export async function cancelSubscriptionPayment(id: number): Promise<Result<{ ok: true }>> {
  return run((token) =>
    partnerSubscriptionApi.cancel(token, z.number().int().positive().parse(id)),
  );
}

const signupInput = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập tên cơ sở.").max(255),
  partnerType: z.enum(["court", "homestay"]),
  representativeName: z.string().trim().min(2, "Vui lòng nhập tên người đại diện.").max(255),
  phone: z.string().trim().min(1, "Vui lòng nhập số điện thoại.").max(20),
  email: z.string().trim().email("Vui lòng nhập email hợp lệ.").max(255),
  address: z.string().trim().max(255).nullable(),
  note: z.string().trim().max(1000).nullable(),
});

/** Khách đăng ký làm đối tác (không cần đăng nhập, backend giới hạn theo IP) */
export async function submitPartnerSignup(
  value: unknown,
): Promise<Result<{ ok: true; token: string }>> {
  try {
    const forwardedFor = (await headers()).get("x-forwarded-for");
    return {
      ok: true,
      data: await partnerSubscriptionApi.signup(signupInput.parse(value), forwardedFor),
    };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}
