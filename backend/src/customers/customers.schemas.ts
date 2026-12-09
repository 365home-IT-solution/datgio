import { z } from "zod";
import { zPage } from "../rooms/values.js";

/** Danh sách khách: tìm theo tên hoặc SĐT, lọc theo trạng thái hoặc đang bị chặn ở chi nhánh nào đó */
export const customerListQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive", "blocked"]).default("all"),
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

/** Admin sửa thông tin khách; số điện thoại không đổi được (khách dùng nó để đăng nhập) */
export const customerUpdateBody = z.object({ fullName, dateOfBirth });

export type CustomerCreateBody = z.infer<typeof customerCreateBody>;
export type CustomerUpdateBody = z.infer<typeof customerUpdateBody>;
export type CustomerListQuery = z.infer<typeof customerListQuery>;
export type CustomerStatusBody = z.infer<typeof customerStatusBody>;
