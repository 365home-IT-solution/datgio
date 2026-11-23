"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { requireAdmin } from "@/features/auth/session";
import { adminApi } from "@/services/backend/admin";
import { BackendError } from "@/services/backend/client";
import { CCCD_PATH } from "@/services/backend/media";
import { wpTags } from "@/services/wordpress/api";
import type {
  Amenity,
  Branch,
  CustomerHit,
  MediaImage,
  MediaUsage,
  OrderDetail,
  Room,
  RoomCalendar,
  RoomType,
  ServiceOption,
} from "@/types/admin";

// Đăng nhập / đăng xuất admin đi qua NextAuth (`signIn` / `signOut` ở trình duyệt), không còn ở đây.

/** Xoá toàn bộ cache dữ liệu WordPress ngay lập tức. */
export async function purgeWordPressCache() {
  await requireAdmin();
  updateTag(wpTags.all);
}

/* ------------------------------------------------------------------ */
/* Quản lý phòng: gọi API quản trị của backend (backend kiểm tra đầy đủ) */
/* ------------------------------------------------------------------ */

export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";

/** Kiểm tra quyền, chạy lời gọi backend, đổi lỗi thành thông báo; thành công thì tải lại dữ liệu trang */
async function run<T>(call: (token: string) => Promise<T>): Promise<ActionResult<T>> {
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

/* Lớp kiểm tra đầu vào ở Next.js: đúng kiểu và giới hạn độ dài; quy tắc nghiệp vụ nằm ở backend */
const text = (max: number) => z.string().max(max).nullable();
const number = z.number().finite().nullable();
const time = z
  .string()
  .regex(/^\d{2}:\d{2}$/)
  .nullable();

const roomTypeInput = z.object({
  name: z.string().min(1).max(255),
  icon: text(255),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
});
const amenityInput = roomTypeInput.extend({ type: z.string().min(1).max(255) });
const branchInput = z.object({
  name: z.string().min(1).max(255),
  description: text(5000),
  lodgingType: text(255),
  managerName: text(255),
  checkinTime: time,
  checkoutTime: time,
  latitude: number,
  longitude: number,
  policy: text(10_000),
  isActive: z.boolean(),
});
const roomInput = z.object({
  name: z.string().min(1).max(255),
  branchId: z.number().int().positive().nullable(),
  roomTypeId: z.number().int().positive().nullable(),
  bedType: text(255),
  areaSqm: number,
  shortDescription: text(1000),
  description: text(20_000),
  price: number,
  priceUnit: text(20),
  fullDayPrice: number,
  discount: number,
  vat: number,
  wifi: text(255),
  hotline: text(255),
  address: text(255),
  checkin: time,
  checkout: time,
  depositOneNight: number,
  depositMultiNight: number,
  depositMinNights: number,
  isActive: z.boolean(),
  isTrend: z.boolean(),
  amenityIds: z.array(z.number().int().positive()).max(200),
  specials: z
    .array(z.object({ title: z.string().max(255), description: text(1000), icon: text(255) }))
    .max(30),
  photos: z
    .array(
      z.object({
        id: z.number().int().positive(),
        altText: text(255),
        title: text(255),
        caption: text(1000),
      }),
    )
    .max(50),
});
const numericId = z.number().int().positive();
const roomId = z.string().regex(/^[0-9A-Za-z]{26}$/);

export async function saveRoomType(
  id: number | null,
  input: unknown,
): Promise<ActionResult<RoomType>> {
  await requireAdmin();
  const body = roomTypeInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createRoomType(token, body.data)
      : adminApi.updateRoomType(token, id, body.data),
  );
}

export async function saveAmenity(
  id: number | null,
  input: unknown,
): Promise<ActionResult<Amenity>> {
  await requireAdmin();
  const body = amenityInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createAmenity(token, body.data)
      : adminApi.updateAmenity(token, id, body.data),
  );
}

export async function saveBranch(id: number | null, input: unknown): Promise<ActionResult<Branch>> {
  await requireAdmin();
  const body = branchInput.safeParse(input);
  if (!body.success || (id !== null && !numericId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null
      ? adminApi.createBranch(token, body.data)
      : adminApi.updateBranch(token, id, body.data),
  );
}

const bookingInput = z.object({
  roomId: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/i),
  guestName: z.string().min(2).max(255),
  guestPhone: text(20),
  checkinAt: z.string().max(40),
  checkoutAt: z.string().max(40),
  amount: z.number().finite().min(0).max(1e12).nullable(),
  surcharge: z.number().finite().min(0).max(1e12),
  note: text(1000),
  guestCount: z.number().int().min(1).max(100),
  paymentStatus: z.enum(["pending", "deposit", "paid", "failed", "cancelled_payment", "refunded"]),
  paymentMethod: z.enum(["cash", "transfer"]).nullable(),
  stage: z.enum(["pending", "checked_in", "staying", "checked_out"]),
  customerId: z.string().uuid().nullable(),
  services: z
    .array(
      z.object({
        serviceId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(30),
  cccdFront: z.string().regex(CCCD_PATH).nullable(),
  cccdBack: z.string().regex(CCCD_PATH).nullable(),
});

/** Lịch khung giờ của một phòng (chỉ đọc) cho bảng chọn giờ trong form tạo booking */
export async function loadRoomCalendar(roomId: string): Promise<RoomCalendar | null> {
  const token = await adminToken();
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(roomId)) return null;
  try {
    return await adminApi.roomCalendar(token, roomId);
  } catch (error) {
    if (error instanceof BackendError) return null;
    throw error;
  }
}

/** Dịch vụ thêm áp dụng cho một chi nhánh (chỉ đọc), dùng khi chọn phòng trong form tạo booking */
export async function listServices(branchId: number | null): Promise<ServiceOption[]> {
  const token = await adminToken();
  if (branchId !== null && !numericId.safeParse(branchId).success) return [];
  try {
    return await adminApi.services(token, branchId ?? undefined);
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/** Tìm thành viên theo tên hoặc số điện thoại cho ô "Thành viên" (chỉ đọc, không làm mới trang) */
export async function findCustomers(q: string): Promise<CustomerHit[]> {
  const token = await adminToken();
  const term = q.trim();
  if (term.length < 2 || term.length > 100) return [];
  try {
    return await adminApi.customers(token, term);
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}

/** Tạo đặt phòng thủ công; backend kiểm tra phòng tồn tại và giờ trả sau giờ nhận */
export async function saveBooking(
  input: unknown,
): Promise<ActionResult<{ id: string; orderCode: string }>> {
  await requireAdmin();
  const body = bookingInput.safeParse(input);
  if (!body.success) return { ok: false, message: INVALID };
  return run((token) => adminApi.createOrder(token, body.data));
}

const orderPatchInput = z.object({
  guestName: z.string().min(2).max(255),
  guestPhone: text(20),
  note: text(1000),
  guestCount: z.number().int().min(1).max(100).nullable(),
  paymentStatus: z.enum(["pending", "deposit", "paid", "failed", "cancelled_payment", "refunded"]),
  stage: z.enum(["pending", "checked_in", "staying", "checked_out"]),
  roomId: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/i),
  checkinAt: z.string().max(40),
  checkoutAt: z.string().max(40),
  amount: z.number().finite().min(0).max(1e12),
  surcharge: z.number().finite().min(0).max(1e12),
});

const orderId = z.string().regex(/^\d{1,18}$/);

/** Lưu chỉnh sửa đơn đặt phòng */
export async function saveOrder(id: string, input: unknown): Promise<ActionResult<OrderDetail>> {
  await requireAdmin();
  const body = orderPatchInput.safeParse(input);
  if (!body.success || !orderId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.updateOrder(token, id, body.data));
}

/** Huỷ đơn đặt phòng (đánh dấu đã huỷ, giữ lại dữ liệu) */
export async function cancelOrder(id: string): Promise<ActionResult<OrderDetail>> {
  await requireAdmin();
  if (!orderId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.cancelOrder(token, id));
}

export async function saveRoom(id: string | null, input: unknown): Promise<ActionResult<Room>> {
  await requireAdmin();
  const body = roomInput.safeParse(input);
  if (!body.success || (id !== null && !roomId.safeParse(id).success)) {
    return { ok: false, message: INVALID };
  }
  return run((token) =>
    id === null ? adminApi.createRoom(token, body.data) : adminApi.updateRoom(token, id, body.data),
  );
}

/* ------------------------------------------------------------------ */
/* Thư viện ảnh: sửa thẻ SEO, xoá, xem nơi đang dùng (tải lên đi qua /api/admin/media) */
/* ------------------------------------------------------------------ */

const mediaMetaInput = z.object({ altText: text(255), title: text(255), caption: text(1000) });

/** Sửa alt / title / caption của ảnh */
export async function saveMedia(id: number, input: unknown): Promise<ActionResult<MediaImage>> {
  await requireAdmin();
  const body = mediaMetaInput.safeParse(input);
  if (!body.success || !numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.updateMedia(token, id, body.data));
}

/** Xoá ảnh chưa dùng (backend từ chối khi ảnh đang dùng hoặc đang xử lý) */
export async function deleteMedia(id: number): Promise<ActionResult<null>> {
  await requireAdmin();
  if (!numericId.safeParse(id).success) return { ok: false, message: INVALID };
  return run((token) => adminApi.deleteMedia(token, id));
}

/** Nơi ảnh đang được dùng (chỉ đọc), cho ngăn chi tiết ảnh */
export async function loadMediaUsage(id: number): Promise<MediaUsage[]> {
  const token = await adminToken();
  if (!numericId.safeParse(id).success) return [];
  try {
    return (await adminApi.mediaUsage(token, id)).items;
  } catch (error) {
    if (error instanceof BackendError) return [];
    throw error;
  }
}
