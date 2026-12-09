"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { accountApi, type RescheduleResult } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const orderCode = z.string().min(1).max(40);
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";

/** Chỉ khách đang đăng nhập; backend tự kiểm tra đơn có đúng của khách không */
async function asCustomer<T>(work: (token: string) => Promise<T>): Promise<Result<T>> {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) return { ok: false, message: "Vui lòng đăng nhập lại." };
  try {
    return { ok: true, data: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function cancelMyBooking(code: string, reason: string) {
  const input = z.object({ code: orderCode, reason: z.string().trim().max(255) }).safeParse({
    code,
    reason,
  });
  if (!input.success) return { ok: false as const, message: INVALID };
  const result = await asCustomer((token) =>
    accountApi.cancelBooking(token, input.data.code, input.data.reason || undefined),
  );
  if (result.ok) refresh();
  return result;
}

export async function rescheduleMyBooking(
  code: string,
  date: string,
  startMinute: number,
  dryRun: boolean,
): Promise<Result<RescheduleResult>> {
  const input = z
    .object({
      code: orderCode,
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startMinute: z.number().int().min(0).max(1439),
      dryRun: z.boolean(),
    })
    .safeParse({ code, date, startMinute, dryRun });
  if (!input.success) return { ok: false, message: INVALID };
  const { code: order, ...body } = input.data;
  const result = await asCustomer((token) => accountApi.reschedule(token, order, body));
  if (result.ok && !dryRun) refresh();
  return result;
}
