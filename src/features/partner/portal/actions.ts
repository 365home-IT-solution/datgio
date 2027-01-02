"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import {
  partnerPortalApi,
  type PortalBookingInput,
  type PortalCourtInput,
} from "@/services/backend/partner-portal";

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

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

async function partnerToken() {
  const account = await getAccount();
  return account?.kind === "partner" ? await getBackendAccessToken() : null;
}

const fail = (error: unknown): { ok: false; message: string } => {
  if (error instanceof BackendError) return { ok: false, message: error.message };
  throw error;
};

/** Lưu sân của chủ sân; backend chỉ nhận sân của đối tác đang đăng nhập và các trường chủ sân được sửa */
export async function portalSaveCourt(id: number, input: PortalCourtInput): Promise<Result> {
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Dữ liệu chưa hợp lệ." };
  const token = await partnerToken();
  if (!token) return { ok: false, message: "Vui lòng đăng nhập lại." };
  try {
    await partnerPortalApi.updateCourt(token, id, input);
    // Trang sân, danh mục, khu vực công khai hiện ngay thông tin mới
    for (const tag of ["courts", "sport-categories", "areas"]) updateTag(tag);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

const bookingInput = z.object({
  courtId: z.number().int().positive(),
  slots: z
    .array(
      z.object({
        unitId: z.number().int().positive(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startMinute: z.number().int().min(0).max(1439),
        endMinute: z.number().int().min(1).max(2880),
      }),
    )
    .min(1)
    .max(50),
  buyer: z.object({ name: z.string().trim().min(2).max(255), phone: z.string().trim().max(20) }),
  note: z.string().trim().max(1000).optional(),
  status: z.enum(["confirmed", "pending"]),
  paidAmount: z.number().int().min(0).max(1e10),
  paymentMethod: z.enum(["cash", "bank_transfer"]),
  services: z.tuple([]),
});

/** Giá của đơn tại quầy (đã áp khuyến mãi) để chủ sân báo khách trước khi tạo */
export async function portalPreviewBooking(
  input: PortalBookingInput,
): Promise<Result<{ total: number }>> {
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Dữ liệu chưa hợp lệ." };
  const token = await partnerToken();
  if (!token) return { ok: false, message: "Vui lòng đăng nhập lại." };
  try {
    const result = await partnerPortalApi.previewBooking(token, parsed.data);
    return { ok: true, total: result.total };
  } catch (error) {
    return fail(error);
  }
}

/** Tạo đơn tại quầy cho khách đến trực tiếp */
export async function portalCreateBooking(
  input: PortalBookingInput,
): Promise<Result<{ code: string }>> {
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Nhập họ tên, số điện thoại và chọn ít nhất một khung giờ." };
  }
  const token = await partnerToken();
  if (!token) return { ok: false, message: "Vui lòng đăng nhập lại." };
  try {
    const result = await partnerPortalApi.createBooking(token, parsed.data);
    refresh();
    return { ok: true, code: result.code };
  } catch (error) {
    return fail(error);
  }
}
