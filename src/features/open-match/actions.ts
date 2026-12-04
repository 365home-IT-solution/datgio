"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { openMatchApi } from "@/services/backend/open-match";

export type OpenMatchResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();
const skill = z.enum(["beginner", "intermediate", "advanced", "pro"]).nullable();
const text = (max: number) => z.string().trim().max(max).nullable();

async function run<T>(work: () => Promise<T>): Promise<OpenMatchResult<T>> {
  try {
    const data = await work();
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: INVALID };
    throw error;
  }
}

/** Token của khách đang đăng nhập; không phải khách thì báo cần đăng nhập */
async function customerToken() {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
  return token;
}

const createInput = z.object({
  bookingId: id,
  playersNeeded: z.number().int().min(1).max(50),
  minSkillLevel: skill,
  maxSkillLevel: skill,
  pricePerPlayer: z.number().int().min(0).max(1e10).nullable(),
  note: text(1000),
  bankBin: text(10),
  bankAccountNumber: text(50),
  bankAccountHolder: text(150),
});

/** Chủ đơn mở kèo từ một đơn đã thanh toán */
export async function createOpenMatch(input: unknown) {
  return run(async () => {
    const token = await customerToken();
    return openMatchApi.create(token, createInput.parse(input));
  });
}

export async function joinOpenMatch(matchId: number) {
  return run(async () => {
    const token = await customerToken();
    return openMatchApi.join(token, id.parse(matchId));
  });
}

export async function leaveOpenMatch(matchId: number) {
  return run(async () => {
    const token = await customerToken();
    return openMatchApi.leave(token, id.parse(matchId));
  });
}

/** Chủ kèo huỷ cả kèo */
export async function cancelOpenMatch(matchId: number) {
  return run(async () => {
    const token = await customerToken();
    return openMatchApi.cancel(token, id.parse(matchId));
  });
}

/** Admin huỷ kèo đang mở hoặc đã đủ người */
export async function adminCancelOpenMatch(matchId: number) {
  const token = await adminToken();
  return run(() => openMatchApi.adminCancel(token, id.parse(matchId)));
}
