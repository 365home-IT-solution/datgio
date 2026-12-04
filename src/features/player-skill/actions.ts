"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { playerSkillApi } from "@/services/backend/player-skill";

export type SkillResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const sport = z.string().trim().min(1).max(100);
const level = z.enum(["beginner", "intermediate", "advanced", "pro"]);
const note = z.string().trim().max(500).nullable();
const id = z.number().int().positive();

async function run<T>(work: () => Promise<T>): Promise<SkillResult<T>> {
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

/** Khách tự khai trình độ một môn (`general` là trình độ chung) */
export async function declareSkill(sportType: string, input: unknown) {
  return run(async () => {
    const token = await customerToken();
    const body = z.object({ level, note }).parse(input);
    return playerSkillApi.declare(token, sport.parse(sportType), body);
  });
}

export async function removeSkill(sportType: string) {
  return run(async () => {
    const token = await customerToken();
    return playerSkillApi.remove(token, sport.parse(sportType));
  });
}

/** Khách xin nhân viên sân đánh giá hoặc xác nhận lại */
export async function requestSkillAssessment(sportType: string) {
  return run(async () => {
    const token = await customerToken();
    return playerSkillApi.requestAssessment(token, sport.parse(sportType));
  });
}

/** Nhân viên đánh giá và xác nhận trình độ cho khách (tạo hoặc ghi đè) */
export async function adminAssessSkill(input: unknown) {
  const token = await adminToken();
  return run(() => {
    const body = z
      .object({ customerId: z.string().uuid(), sportType: sport, level, note })
      .parse(input);
    return playerSkillApi.adminCreate(token, body);
  });
}

export async function adminUpdateSkill(skillId: number, input: unknown) {
  const token = await adminToken();
  return run(() =>
    playerSkillApi.adminUpdate(token, id.parse(skillId), z.object({ level, note }).parse(input)),
  );
}

export async function adminRemoveSkill(skillId: number) {
  const token = await adminToken();
  return run(() => playerSkillApi.adminRemove(token, id.parse(skillId)));
}
