"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { accountApi, type PackageOrder } from "@/services/backend/account";
import { BackendError } from "@/services/backend/client";

export type PackageResult = { ok: true; order: PackageOrder } | { ok: false; message: string };

async function run(work: (token: string) => Promise<PackageOrder>): Promise<PackageResult> {
  try {
    const token = await getBackendAccessToken();
    if (!token)
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    return { ok: true, order: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

const code = z.string().min(1).max(20);

/** Tạo đơn mua gói bằng QR (đang có đơn chờ cho gói này thì dùng lại đơn đó) */
export async function buyPackage(planId: number): Promise<PackageResult> {
  // IP thật của khách để backend giới hạn tạo đơn theo IP (như 365sport), không phải IP server Next.js
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return run((token) =>
    accountApi.buyPackage(token, z.number().int().positive().parse(planId), forwardedFor),
  );
}

/** Trạng thái đơn mua gói, để trang tự cập nhật khi tiền về */
export async function loadPackageOrder(orderCode: string): Promise<PackageResult> {
  return run((token) => accountApi.packageOrder(token, code.parse(orderCode)));
}

/** Tải ảnh biên lai cho đơn mua gói */
export async function uploadPackageProof(formData: FormData): Promise<PackageResult> {
  return run(async (token) => {
    const orderCode = code.parse(formData.get("code"));
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new BackendError(400, "file_required", "Vui lòng chọn ảnh biên lai.");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new BackendError(413, "file_too_large", "Ảnh quá lớn, tối đa 8 MB.");
    }
    return accountApi.uploadPackageProof(token, orderCode, file);
  });
}
