"use server";

import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { BackendError } from "@/services/backend/client";
import { type PayosSetup, partnerPaymentApi } from "@/services/backend/partner-payment";
import type { BankAccount, CourtSettlement } from "@/types/admin";

export type PaymentResult =
  { ok: true; account: BankAccount | null } | { ok: false; message: string };

const input = z.object({
  bankCode: z.string().trim().min(2, "Nhập mã ngân hàng.").max(20),
  bankBin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "BIN ngân hàng gồm 6 chữ số."),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{6,20}$/, "Số tài khoản gồm 6 đến 20 chữ số."),
  accountHolder: z.string().trim().min(2, "Nhập tên chủ tài khoản.").max(255),
  note: z.string().trim().max(255).nullable(),
});

async function run(work: (token: string) => Promise<BankAccount | null>): Promise<PaymentResult> {
  try {
    const token = await getBackendAccessToken();
    if (!token)
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    return { ok: true, account: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Tài khoản nhận tiền hiện tại của đối tác đang đăng nhập */
export async function loadPartnerBankAccount(): Promise<PaymentResult> {
  return run((token) => partnerPaymentApi.get(token));
}

/** Đối tác tự lưu tài khoản nhận tiền chuyển khoản, có hiệu lực ngay (không cần admin duyệt) */
export async function savePartnerBankAccount(value: unknown): Promise<PaymentResult> {
  return run((token) => partnerPaymentApi.save(token, input.parse(value)));
}

export type SettlementsResult =
  { ok: true; items: CourtSettlement[] } | { ok: false; message: string };

/** Bảng đối soát hoa hồng theo tháng của đối tác đang đăng nhập (chỉ xem) */
export async function loadPartnerSettlements(): Promise<SettlementsResult> {
  try {
    const token = await getBackendAccessToken();
    if (!token) {
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    }
    return { ok: true, items: (await partnerPaymentApi.settlements(token)).items };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

export type PayosResult = { ok: true; setup: PayosSetup } | { ok: false; message: string };

const payosInput = z.object({
  clientId: z.string().trim().max(255).optional(),
  apiKey: z.string().trim().max(255).optional(),
  checksumKey: z.string().trim().max(255).optional(),
  isActive: z.boolean(),
});

async function runPayos(work: (token: string) => Promise<PayosSetup>): Promise<PayosResult> {
  try {
    const token = await getBackendAccessToken();
    if (!token) {
      return { ok: false, message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    }
    return { ok: true, setup: await work(token) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Trạng thái khoá PayOS của đối tác đang đăng nhập (không có khoá bí mật) */
export async function loadPartnerPayos(): Promise<PayosResult> {
  return runPayos((token) => partnerPaymentApi.payos(token));
}

/** Đối tác lưu khoá PayOS riêng; để trống một khoá thì giữ khoá cũ */
export async function savePartnerPayos(value: unknown): Promise<PayosResult> {
  return runPayos((token) => partnerPaymentApi.savePayos(token, payosInput.parse(value)));
}

/** Xoá khoá PayOS riêng (quay về khoá chung của nền tảng nếu có) */
export async function removePartnerPayos(): Promise<PayosResult> {
  return runPayos((token) => partnerPaymentApi.removePayos(token));
}
