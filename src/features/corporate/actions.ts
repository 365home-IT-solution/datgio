"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { corporateApi } from "@/services/backend/corporate";
import type { CorporateAccount } from "@/types/corporate";

export type CorporateResult<T> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();

/** Kiểm tra quyền admin, gọi backend, đổi lỗi thành thông báo và tải lại dữ liệu trang */
async function run<T>(call: (token: string) => Promise<T>): Promise<CorporateResult<T>> {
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

const accountInput = z.object({
  companyName: z.string().trim().min(1).max(255),
  taxCode: z.string().trim().max(50).nullable(),
  contactName: z.string().trim().min(1).max(255),
  contactPhone: z.string().trim().min(1).max(20),
  contactEmail: z.string().trim().email().max(255).nullable(),
  billingAddress: z.string().trim().max(1000).nullable(),
  monthlyHourQuota: z.number().min(0).max(100_000),
  status: z.enum(["active", "suspended"]),
  notes: z.string().trim().max(2000).nullable(),
});

export async function saveCorporate(
  accountId: number | null,
  input: unknown,
): Promise<CorporateResult<CorporateAccount>> {
  const body = accountInput.safeParse(input);
  if (!body.success || (accountId !== null && !id.safeParse(accountId).success)) {
    await adminToken();
    return { ok: false, message: INVALID };
  }
  return run((token) => corporateApi.save(token, accountId, body.data));
}

export async function removeCorporate(accountId: number): Promise<CorporateResult<{ ok: true }>> {
  if (!id.safeParse(accountId).success) return { ok: false, message: INVALID };
  return run((token) => corporateApi.remove(token, accountId));
}

export async function addCorporateEmployee(accountId: number, phone: string) {
  const body = z
    .object({ id, phone: z.string().trim().min(6).max(20) })
    .safeParse({ id: accountId, phone });
  if (!body.success) return { ok: false, message: "Nhập số điện thoại của khách." } as const;
  return run((token) => corporateApi.addEmployee(token, body.data.id, body.data.phone));
}

export async function removeCorporateEmployee(accountId: number, employeeId: number) {
  if (!id.safeParse(accountId).success || !id.safeParse(employeeId).success) {
    return { ok: false, message: INVALID } as const;
  }
  return run((token) => corporateApi.removeEmployee(token, accountId, employeeId));
}

/** Chốt kỳ: về 0 giờ đã dùng, dời ngày bắt đầu kỳ thêm một tháng */
export async function closeCorporateCycle(accountId: number) {
  if (!id.safeParse(accountId).success) return { ok: false, message: INVALID } as const;
  return run((token) => corporateApi.closeCycle(token, accountId));
}

/** Công ty còn hoạt động cho ô chọn ở form tạo đơn đặt sân */
export async function loadCorporateOptions(): Promise<CorporateAccount[]> {
  const token = await adminToken();
  try {
    return await corporateApi.options(token);
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}
