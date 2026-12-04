"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { coachApi } from "@/services/backend/coach";
import type { Coach } from "@/types/coach";

export type CoachResult<T> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();

const optional = (max: number) => z.string().trim().max(max).nullable();
const coachInput = z.object({
  courtId: id,
  name: z.string().trim().min(2).max(255),
  phone: optional(20),
  email: z.string().trim().email().max(255).nullable(),
  photo: optional(500),
  specialties: optional(500),
  certifications: optional(500),
  bio: optional(5000),
  yearsExperience: z.number().int().min(0).max(80),
  hourlyRate: z.number().int().min(0).max(1e9),
  isActive: z.boolean(),
});

async function run<T>(call: (token: string) => Promise<T>): Promise<CoachResult<T>> {
  const token = await adminToken();
  try {
    const data = await call(token);
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function saveCoach(
  coachId: number | null,
  input: unknown,
): Promise<CoachResult<Coach>> {
  const body = coachInput.safeParse(input);
  if (!body.success || (coachId !== null && !id.safeParse(coachId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => coachApi.save(token, coachId, body.data));
}

/** Đã có đơn thì backend từ chối: chuyển sang ngừng hoạt động thay vì xoá */
export async function removeCoach(coachId: number): Promise<CoachResult<{ ok: true }>> {
  if (!id.safeParse(coachId).success) return { ok: false, message: INVALID };
  return run((token) => coachApi.remove(token, coachId));
}

/**
 * HLV đang hoạt động của chi nhánh cho ô chọn khi đặt sân (dữ liệu công khai); có khung giờ thì bỏ HLV đang bận.
 * Lỗi mạng hoặc dữ liệu sai thì trả danh sách rỗng, không chặn việc đặt sân.
 */
export async function loadCoachOptions(
  courtId: number,
  slots: { date: string; startMinute: number; endMinute: number }[],
): Promise<Coach[]> {
  const parsed = z
    .object({
      courtId: id,
      slots: z
        .array(
          z.object({
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            startMinute: z.number().int().min(0).max(2880),
            endMinute: z.number().int().min(1).max(2880),
          }),
        )
        .max(50),
    })
    .safeParse({ courtId, slots });
  if (!parsed.success) return [];
  const query = parsed.data.slots
    .map((slot) => `${slot.date}|${slot.startMinute}|${slot.endMinute}`)
    .join(",");
  try {
    return (await coachApi.forCourt(parsed.data.courtId, query)).items;
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}
