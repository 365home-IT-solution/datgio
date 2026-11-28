"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { normalizePhone } from "@/lib/phone";
import { BackendError } from "@/services/backend/client";
import {
  courtBookingApi,
  type CourtAvailability,
  type CreatedBooking,
  type GuestOrder,
  type PaymentStatus,
  type TransferInfo,
} from "@/services/backend/court-booking-public";

/** Kết quả của action: lỗi nghiệp vụ trả `message` tiếng Việt để hiện ngay, không ném ra ngoài */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ.");
const slot = z.object({
  unitId: z.number().int().positive(),
  date,
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(2880),
});
const courtId = z.number().int().positive();

async function run<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Lưới giờ trống của các sân chơi trong một ngày (công khai) */
export async function loadAvailability(
  court: number,
  day: string,
): Promise<ActionResult<CourtAvailability>> {
  return run(() => courtBookingApi.availability(courtId.parse(court), date.parse(day)));
}

/** Giá của từng khung giờ đang chọn, cùng thứ tự đầu vào */
export async function quoteSlots(court: number, slots: unknown): Promise<ActionResult<number[]>> {
  return run(async () => {
    const id = courtId.parse(court);
    const list = z.array(slot).max(20).parse(slots);
    const quotes = await Promise.all(list.map((item) => courtBookingApi.quote(id, item)));
    return quotes.map((quote) => quote.price);
  });
}

const createInput = z.object({
  courtId,
  slots: z.array(slot).min(1, "Chọn ít nhất một khung giờ.").max(20, "Tối đa 20 khung giờ."),
  name: z.string().trim().min(2, "Nhập họ tên.").max(255),
  phone: z.string().trim(),
  email: z.string().trim().max(255).optional(),
  note: z.string().trim().max(1000).optional(),
});

/**
 * Tạo đơn đặt sân: khách đã đăng nhập thì đơn gắn tài khoản (xem được ở /tai-khoan/), chưa đăng nhập thì đặt như
 * khách vãng lai bằng họ tên và số điện thoại. Backend giữ chỗ 60 phút, chưa thanh toán thì đơn tự huỷ.
 */
export async function createCourtBooking(input: unknown): Promise<ActionResult<CreatedBooking>> {
  return run(async () => {
    const data = createInput.parse(input);
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) {
        return courtBookingApi.createCustomer(
          token,
          { courtId: data.courtId, slots: data.slots, note: data.note || undefined },
          forwardedFor,
        );
      }
    }
    const phone = normalizePhone(data.phone);
    if (!phone)
      throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    return courtBookingApi.createGuest(
      {
        courtId: data.courtId,
        slots: data.slots,
        buyer: { name: data.name, phone, email: data.email || null },
        note: data.note || undefined,
      },
      forwardedFor,
    );
  });
}

/** Trạng thái đơn vừa tạo, để màn hình xác nhận tự cập nhật khi đơn được thanh toán hoặc hết hạn */
export async function loadBookingStatus(
  code: string,
  phone: string,
): Promise<ActionResult<PaymentStatus>> {
  return run(async () => {
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) return courtBookingApi.customerStatus(token, z.string().min(1).parse(code));
    }
    return courtBookingApi.guestStatus(
      z.string().min(1).parse(code),
      z.string().min(1).parse(phone),
    );
  });
}

/** Tra cứu các đơn của khách vãng lai theo số điện thoại (mới nhất trước, tối đa 50) */
export async function lookupGuestBookings(phoneInput: string): Promise<ActionResult<GuestOrder[]>> {
  return run(async () => {
    const phone = normalizePhone(String(phoneInput ?? ""));
    if (!phone) {
      throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    }
    const forwardedFor = (await headers()).get("x-forwarded-for");
    return (await courtBookingApi.guestList(phone, forwardedFor)).items;
  });
}

/** Huỷ đơn chưa thanh toán của khách vãng lai; đơn đã thanh toán backend từ chối và hướng dẫn liên hệ */
export async function cancelGuestBooking(
  code: string,
  phoneInput: string,
): Promise<ActionResult<GuestOrder>> {
  return run(async () => {
    const phone = normalizePhone(String(phoneInput ?? ""));
    if (!phone) throw new BackendError(400, "phone_invalid", "Số điện thoại chưa đúng.");
    const forwardedFor = (await headers()).get("x-forwarded-for");
    return courtBookingApi.guestCancel(z.string().min(1).max(40).parse(code), phone, forwardedFor);
  });
}

/** Thông tin chuyển khoản VietQR của đơn chờ thanh toán; `null` khi không cần hoặc chưa cấu hình tài khoản nhận tiền */
export async function loadTransfer(
  code: string,
  phone: string,
): Promise<ActionResult<TransferInfo | null>> {
  return run(async () => {
    const orderCode = z.string().min(1).max(40).parse(code);
    const account = await getAccount();
    if (account?.kind === "customer") {
      const token = await getBackendAccessToken();
      if (token) return courtBookingApi.customerTransfer(token, orderCode);
    }
    return courtBookingApi.guestTransfer(orderCode, z.string().min(1).max(20).parse(phone));
  });
}
