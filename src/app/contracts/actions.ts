"use server";

import { headers } from "next/headers";
import { z } from "zod";
import type { ContractPublicView } from "@/types/admin";
import { BackendError } from "@/services/backend/client";
import { contractPublicApi } from "@/services/backend/contract-public";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const FAILED = "Không thực hiện được. Vui lòng thử lại.";
const token = z.string().min(10).max(200);

async function ip() {
  return (await headers()).get("x-forwarded-for");
}

function fail(error: unknown): { ok: false; message: string } {
  return { ok: false, message: error instanceof BackendError ? error.message : FAILED };
}

export async function signContract(
  tokenValue: string,
  signerName: string,
  agree: boolean,
): Promise<Result<{ signedAt: string }>> {
  const body = z
    .object({ token, signerName: z.string().trim().min(2).max(255), agree: z.literal(true) })
    .safeParse({ token: tokenValue, signerName, agree });
  if (!body.success) return { ok: false, message: "Nhập họ tên và xác nhận đã đọc, đồng ý." };
  try {
    const data = await contractPublicApi.sign(
      body.data.token,
      { signerName: body.data.signerName, agree: true },
      await ip(),
    );
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function openSharedContract(
  tokenValue: string,
  password: string,
): Promise<Result<ContractPublicView>> {
  if (!token.safeParse(tokenValue).success) return { ok: false, message: FAILED };
  try {
    return {
      ok: true,
      data: await contractPublicApi.share(tokenValue, password || undefined, await ip()),
    };
  } catch (error) {
    return fail(error);
  }
}
