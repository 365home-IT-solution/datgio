"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { partnerPortalApi } from "@/services/backend/partner-portal";

/** Nhận sân hoặc trả sân; backend kiểm tra đơn có thuộc sân của đối tác và đúng khung giờ */
export async function portalCheck(
  id: number,
  step: "in" | "out",
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsed = z
    .object({ id: z.number().int().positive(), step: z.enum(["in", "out"]) })
    .safeParse({ id, step });
  if (!parsed.success) return { ok: false, message: "Dữ liệu chưa hợp lệ." };
  const account = await getAccount();
  const token = account?.kind === "partner" ? await getBackendAccessToken() : null;
  if (!token) return { ok: false, message: "Vui lòng đăng nhập lại." };
  try {
    if (step === "in") await partnerPortalApi.checkIn(token, id);
    else await partnerPortalApi.checkOut(token, id);
    refresh();
    return { ok: true };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}
