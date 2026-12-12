"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { requireAdmin } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { broadcastApi } from "@/services/backend/broadcast";

export type BroadcastResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";

async function run<T>(work: (token: string) => Promise<T>): Promise<BroadcastResult<T>> {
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
  body: z.string().trim().min(1).max(1000),
  audience: z.enum(["all", "phones"]),
  phones: z.array(z.string().trim().max(20)).max(500).nullable(),
  scheduledAt: z.iso.datetime({ offset: true }).nullable(),
});

/** Gửi ngay hoặc hẹn giờ thông báo; quy tắc nghiệp vụ (số điện thoại, giờ hẹn) kiểm tra ở backend */
export async function sendBroadcast(raw: unknown) {
  await requireAdmin();
  const body = input.safeParse(raw);
  if (!body.success) return { ok: false, message: INVALID } as const;
  return run((token) => broadcastApi.create(token, body.data));
}

export async function cancelBroadcast(id: number) {
  await requireAdmin();
  if (!z.number().int().positive().safeParse(id).success) {
    return { ok: false, message: INVALID } as const;
  }
  return run((token) => broadcastApi.cancel(token, id));
}

const bookingInput = z.object({
  bookingIds: z.array(z.number().int().positive()).min(1).max(200),
  title: z.string().trim().min(1).max(255),
  body: z.string().trim().min(1).max(1000),
});

/** Gửi thông báo cho khách của các đơn đặt sân đã chọn */
export async function sendBookingBroadcast(raw: unknown) {
  await requireAdmin();
  const body = bookingInput.safeParse(raw);
  if (!body.success) return { ok: false, message: INVALID } as const;
  return run((token) => broadcastApi.createForBookings(token, body.data));
}
