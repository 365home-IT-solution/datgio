import { z } from "zod";
import { zPage } from "../common/values.js";

/** Danh sách khách: tìm theo tên hoặc SĐT, lọc theo trạng thái hoặc đang bị chặn ở chi nhánh nào đó */
export const customerListQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive", "blocked"]).default("all"),
  /** Như `TrashedFilter` của 365sport: bỏ qua khách đã xoá (mặc định), lẫn cả hai, hoặc chỉ khách đã xoá */
  trashed: z.enum(["without", "with", "only"]).default("without"),
});

/** Khoá (`inactive`) hoặc mở lại (`active`) tài khoản khách */
export const customerStatusBody = z.object({
  status: z.enum(["active", "inactive"]),
});

const fullName = z.string().trim().min(2, "Vui lòng nhập họ và tên.").max(255);
const dateOfBirth = z.iso.date("Ngày sinh chưa đúng.").nullish();

/** Admin tạo khách (khách đến sân trực tiếp): chưa có mật khẩu, sau này đăng nhập bằng OTP qua số này */
export const customerCreateBody = z.object({
  phone: z.string().trim().min(1, "Vui lòng nhập số điện thoại.").max(20),
  fullName,
  dateOfBirth,
});

/**
 * Admin sửa thông tin khách. Đổi số điện thoại thì khách đăng nhập bằng số mới (số cũ hết hiệu lực); số mới chưa xác thực
 * trừ khi admin đánh dấu đã xác thực.
 */
export const customerUpdateBody = z.object({
  fullName,
  dateOfBirth,
  phone: z.string().trim().min(1, "Vui lòng nhập số điện thoại.").max(20).optional(),
  phoneVerified: z.boolean().optional(),
});

/** Gán một mã giảm giá cho nhiều khách cùng lúc (chỉ những khách này dùng được mã) */
export const assignCouponBody = z.object({
  couponId: z.number().int().positive(),
  customerIds: z.array(z.string().uuid()).min(1, "Chọn ít nhất một khách.").max(500),
});
export type AssignCouponBody = z.infer<typeof assignCouponBody>;

export type CustomerCreateBody = z.infer<typeof customerCreateBody>;
export type CustomerUpdateBody = z.infer<typeof customerUpdateBody>;
export type CustomerListQuery = z.infer<typeof customerListQuery>;
export type CustomerStatusBody = z.infer<typeof customerStatusBody>;
