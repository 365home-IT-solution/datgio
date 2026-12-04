"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { requireAdmin } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { cameraApi } from "@/services/backend/camera";

export type CameraResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

async function run<T>(work: (token: string) => Promise<T>): Promise<CameraResult<T>> {
  await requireAdmin();
  try {
    const data = await work(await adminToken());
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

const cameraInput = z.object({
  courtId: id,
  name: z.string().trim().min(1).max(255),
  streamKey: z.string().trim().min(1).max(255),
  frigateCameraName: z.string().trim().max(255).nullable(),
  rtspUrl: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(500).nullable(),
  isActive: z.boolean(),
  alertEnabled: z.boolean(),
  alertStart: hhmm.nullable(),
  alertEnd: hhmm.nullable(),
});

/** Thêm (id rỗng) hoặc sửa camera; quy tắc nghiệp vụ (sân, trùng nguồn, giờ cảnh báo) kiểm tra ở backend */
export async function saveCamera(cameraId: number | null, input: unknown) {
  const body = cameraInput.safeParse(input);
  if (!body.success || (cameraId !== null && !id.safeParse(cameraId).success)) {
    await requireAdmin();
    return { ok: false, message: INVALID } as const;
  }
  return run((token) =>
    cameraId === null
      ? cameraApi.create(token, body.data)
      : cameraApi.update(token, cameraId, body.data),
  );
}

export async function deleteCamera(cameraId: number) {
  if (!id.safeParse(cameraId).success) {
    await requireAdmin();
    return { ok: false, message: INVALID } as const;
  }
  return run((token) => cameraApi.remove(token, cameraId));
}

const settingsInput = z.object({
  baseUrl: z.string().trim().max(255).nullable(),
  username: z.string().trim().max(255).nullable(),
  password: z.string().max(255).optional(),
});

export async function saveCameraSettings(input: unknown) {
  const body = settingsInput.safeParse(input);
  if (!body.success) {
    await requireAdmin();
    return { ok: false, message: INVALID } as const;
  }
  return run((token) =>
    cameraApi.saveSettings(token, { ...body.data, baseUrl: body.data.baseUrl || null }),
  );
}

export async function testCameraConnection() {
  return run((token) => cameraApi.test(token));
}

export async function acknowledgeCameraAlert(alertId: number, note: string | null) {
  if (!id.safeParse(alertId).success) {
    await requireAdmin();
    return { ok: false, message: INVALID } as const;
  }
  return run((token) => cameraApi.acknowledge(token, alertId, note?.trim() || null));
}
