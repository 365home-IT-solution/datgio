"use server";

import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { accountApi, type ChatMessage, type ChatThread } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export type ChatResult<T> = { ok: true; data: T } | { ok: false; message: string };

const EXPIRED = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

async function run<T>(job: (token: string) => Promise<T>): Promise<ChatResult<T>> {
  try {
    const token = await getBackendAccessToken();
    if (!token) return { ok: false, message: EXPIRED };
    return { ok: true, data: await job(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Gửi một tin nhắn cho quản trị */
export async function sendChatMessage(body: string): Promise<ChatResult<ChatMessage>> {
  const parsed = z.string().trim().min(1).max(2000).safeParse(body);
  if (!parsed.success) return { ok: false, message: "Nhập nội dung từ 1 đến 2000 ký tự." };
  return run((token) => accountApi.sendChat(token, parsed.data));
}

/** Tải lại cuộc trò chuyện (hỏi lại định kỳ) hoặc các tin cũ hơn `beforeId` */
export async function loadChat(beforeId?: string): Promise<ChatResult<ChatThread>> {
  const parsed = z
    .string()
    .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/i)
    .optional()
    .safeParse(beforeId);
  if (!parsed.success) return { ok: false, message: "Tham số không hợp lệ." };
  return run((token) => accountApi.chat(token, parsed.data));
}

/** Đánh dấu đã đọc các tin của quản trị */
export async function markChatRead(): Promise<ChatResult<true>> {
  return run(async (token) => {
    await accountApi.readChat(token);
    return true as const;
  });
}
