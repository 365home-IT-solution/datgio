"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { BackendError } from "@/services/backend/client";
import { submitCmsForm } from "@/services/backend/public-content";

export type CmsFormResult = { ok: true; message: string } | { ok: false; message: string };

const valuesSchema = z.record(
  z.string().max(100),
  z.union([z.string().max(10000), z.array(z.string().max(500)).max(50)]),
);

/** Khách gửi biểu mẫu CMS; backend kiểm tra từng trường và giới hạn số lần gửi theo IP. */
export async function sendCmsForm(id: number, values: unknown): Promise<CmsFormResult> {
  const parsedId = z.number().int().positive().safeParse(id);
  const parsed = valuesSchema.safeParse(values);
  if (!parsedId.success || !parsed.success) {
    return { ok: false, message: "Thông tin gửi lên không hợp lệ." };
  }
  try {
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const result = await submitCmsForm(parsedId.data, parsed.data, forwardedFor);
    return { ok: true, message: result.message ?? "Cảm ơn bạn, chúng tôi đã nhận được thông tin." };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}
