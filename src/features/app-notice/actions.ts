"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { requireAdmin } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { appNoticeApi } from "@/services/backend/app-notice";

export type AppNoticeResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();

async function run<T>(work: (token: string) => Promise<T>): Promise<AppNoticeResult<T>> {
  try {
    const data = await work(await adminToken());
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

const input = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(255).nullable(),
  items: z
    .array(
      z.object({ title: z.string().trim().min(1).max(255), image: z.string().max(500).nullable() }),
    )
    .max(30),
});

/** Thêm (id rỗng) hoặc sửa thông báo vào ứng dụng; giới hạn độ dài kiểm tra lại ở backend */
export async function saveAppNotice(noticeId: number | null, raw: unknown) {
  await requireAdmin();
  const body = input.safeParse(raw);
  if (!body.success || (noticeId !== null && !id.safeParse(noticeId).success)) {
    return { ok: false, message: INVALID } as const;
  }
  return run((token) =>
    noticeId === null
      ? appNoticeApi.create(token, body.data)
      : appNoticeApi.update(token, noticeId, body.data),
  );
}

export async function deleteAppNotice(noticeId: number) {
  await requireAdmin();
  if (!id.safeParse(noticeId).success) return { ok: false, message: INVALID } as const;
  return run((token) => appNoticeApi.remove(token, noticeId));
}
