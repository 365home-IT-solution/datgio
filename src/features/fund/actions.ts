"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { fundApi } from "@/services/backend/fund";
import type { FundMessage, FundSummary } from "@/types/fund";

export type FundResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const code = z.string().trim().length(8);
const id = z.number().int().positive();

async function run<T>(work: (token: string) => Promise<T>, reload = true): Promise<FundResult<T>> {
  try {
    const account = await getAccount();
    const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
    if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
    const data = await work(token);
    if (reload) refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: INVALID };
    throw error;
  }
}

const createInput = z.object({
  title: z.string().trim().min(3).max(150),
  note: z.string().trim().max(1000).nullable(),
  targetAmount: z.number().int().min(1000).max(1_000_000_000),
  bankBin: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,50}$/),
  bankAccountHolder: z.string().trim().min(2).max(150),
  courtId: z.number().int().positive().nullable(),
  slotDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  slotStartMinute: z.number().int().min(0).max(1440).nullable(),
  slotEndMinute: z.number().int().min(0).max(1440).nullable(),
  teamCode: z.string().trim().length(8).nullable(),
});

export async function createFund(input: unknown): Promise<FundResult<FundSummary>> {
  return run((token) => fundApi.create(token, createInput.parse(input)));
}

/** Xin vào quỹ bằng mã; trưởng nhóm duyệt sau */
export async function joinFund(fundCode: string) {
  return run((token) => fundApi.join(token, code.parse(fundCode.trim().toUpperCase())));
}

export async function decideFundMember(
  fundCode: string,
  memberId: number,
  decision: "approved" | "rejected",
) {
  return run((token) =>
    fundApi.decideMember(token, code.parse(fundCode), id.parse(memberId), decision),
  );
}

export async function decideFundContribution(
  fundCode: string,
  contributionId: number,
  decision: "confirmed" | "rejected",
) {
  return run((token) =>
    fundApi.decideContribution(token, code.parse(fundCode), id.parse(contributionId), decision),
  );
}

export async function closeFund(fundCode: string) {
  return run((token) => fundApi.close(token, code.parse(fundCode)));
}

/** Gửi biên lai góp quỹ: `formData` có `code`, `amount` và `file` */
export async function contributeFund(formData: FormData): Promise<FundResult<null>> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Vui lòng chọn ảnh biên lai." };
  }
  if (file.size > MAX_RECEIPT_BYTES) return { ok: false, message: "Ảnh quá lớn, tối đa 8 MB." };
  return run(async (token) => {
    const fundCode = code.parse(formData.get("code"));
    const amount = z.coerce.number().int().min(1000).parse(formData.get("amount"));
    await fundApi.contribute(token, fundCode, amount, file);
    return null;
  });
}

export async function pollFundMessages(
  fundCode: string,
  afterId?: number,
): Promise<FundResult<FundMessage[]>> {
  return run(async (token) => {
    const result = await fundApi.messages(token, code.parse(fundCode), {
      afterId: afterId ? id.parse(afterId) : undefined,
    });
    return result.items;
  }, false);
}

export async function sendFundMessage(
  fundCode: string,
  text: string,
): Promise<FundResult<FundMessage>> {
  return run(
    (token) =>
      fundApi.sendMessage(
        token,
        code.parse(fundCode),
        z.string().trim().min(1).max(1000).parse(text),
      ),
    false,
  );
}
