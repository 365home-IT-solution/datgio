"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { accountApi } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export type AccountResult = { ok: true } | { ok: false; message: string };

async function run(work: (token: string) => Promise<unknown>): Promise<AccountResult> {
  try {
    const token = await getBackendAccessToken();
    if (!token)
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    await work(token);
    refresh();
    return { ok: true };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

const invoiceInput = z.object({
  code: z.string().min(1).max(40),
  companyName: z.string().trim().min(1, "Nhập tên công ty.").max(255),
  taxCode: z
    .string()
    .trim()
    .regex(/^\d{10}(-?\d{3})?$/, "Mã số thuế phải gồm 10 hoặc 13 chữ số."),
  address: z.string().trim().min(1, "Nhập địa chỉ.").max(500),
  email: z.string().trim().email("Email không hợp lệ.").max(255),
  note: z.string().trim().max(500).nullable(),
});

/** Gửi yêu cầu xuất hoá đơn VAT cho một đơn đã thanh toán của tôi */
export async function requestCourtInvoice(input: unknown): Promise<AccountResult> {
  return run(async (token) => {
    const { code, ...body } = invoiceInput.parse(input);
    await accountApi.requestInvoice(token, code, body);
  });
}

/** Huỷ đăng ký báo khi có chỗ trống */
export async function removeCourtWaitlist(id: number): Promise<AccountResult> {
  return run(async (token) => {
    await accountApi.removeWaitlist(token, z.number().int().positive().parse(id));
  });
}

/** Đánh dấu đã đọc mọi thông báo */
export async function readCourtNotifications(): Promise<AccountResult> {
  return run((token) => accountApi.readNotifications(token));
}
