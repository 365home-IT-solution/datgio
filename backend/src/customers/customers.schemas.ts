import { z } from "zod";
import { zPage, zText } from "../rooms/values.js";

/** Danh sách khách: tìm theo tên hoặc SĐT, lọc theo trạng thái hoặc đang bị chặn ở chi nhánh nào đó */
export const customerListQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive", "blocked"]).default("all"),
});

/** Khoá (`inactive`) hoặc mở lại (`active`) tài khoản khách */
export const customerStatusBody = z.object({
  status: z.enum(["active", "inactive"]),
});

/** Chặn khách ở một sân thể thao, lý do không bắt buộc */
export const customerBlockBody = z.object({
  reason: zText(500).optional(),
});

export type CustomerListQuery = z.infer<typeof customerListQuery>;
export type CustomerStatusBody = z.infer<typeof customerStatusBody>;
export type CustomerBlockBody = z.infer<typeof customerBlockBody>;
