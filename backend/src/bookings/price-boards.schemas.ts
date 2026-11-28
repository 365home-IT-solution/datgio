import { z } from "zod";
import { priceTableSchema } from "../courts/court-pricing.js";
import { zId, zPage, zText } from "../rooms/values.js";
import { zDate } from "./bookings.schemas.js";

const zRange = z
  .object({
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .refine((range) => range.startMinute < range.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  });

/**
 * Bảng giá nâng cao: phạm vi (sân chơi, chi nhánh hoặc đối tác), khoảng ngày, thứ, độ ưu tiên và cách điều chỉnh giá
 * (% hoặc số tiền, tuỳ chọn chỉ các khoảng giờ). Bỏ trống ngày nghĩa là không giới hạn; bỏ trống thứ nghĩa là mọi ngày.
 */
export const boardSpecBody = z
  .object({
    name: z.string().trim().min(2, "Nhập tên bảng giá.").max(255),
    note: zText(1000).optional(),
    scope: z.enum(["units", "courts", "partner"], "Chọn phạm vi áp dụng."),
    /** Phạm vi đối tác */
    partnerId: z.uuid("Chọn đối tác.").optional(),
    /** Phạm vi chi nhánh */
    courtIds: z.array(zId).max(100).default([]),
    /** Phạm vi sân chơi */
    unitIds: z.array(zId).max(300).default([]),
    startDate: zDate.nullable().optional(),
    endDate: zDate.nullable().optional(),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable().optional(),
    priority: z.number().int().min(0, "Độ ưu tiên từ 0 đến 100.").max(100).default(0),
    isActive: z.boolean().default(true),
    /** `adjust` điều chỉnh giá của sân (cần `type` và `value`); `override` thay bằng bộ giá riêng `sheet` */
    mode: z.enum(["adjust", "override"]).default("adjust"),
    type: z.enum(["percentage", "fixed"], "Chọn cách điều chỉnh giá.").optional(),
    value: z.number().min(-1e9).max(1e9).optional(),
    ranges: z.array(zRange).max(12).nullable().optional(),
    /** Bộ giá riêng của bảng ghi đè: cột giá và khung giờ theo thứ như bảng giá của sân */
    sheet: priceTableSchema.nullable().optional(),
    presetCode: z.enum(["weekend", "holiday", "low_hours", "opening"]).optional(),
  })
  .superRefine((spec, ctx) => {
    if (spec.scope === "units" && spec.unitIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["unitIds"], message: "Chọn ít nhất một sân chơi." });
    }
    if (spec.scope === "courts" && spec.courtIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["courtIds"], message: "Chọn ít nhất một chi nhánh." });
    }
    if (spec.scope === "partner" && !spec.partnerId) {
      ctx.addIssue({ code: "custom", path: ["partnerId"], message: "Chọn đối tác." });
    }
    if (spec.startDate && spec.endDate && spec.startDate > spec.endDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
      });
    }
    if (spec.mode === "override") {
      if (!spec.sheet) {
        ctx.addIssue({
          code: "custom",
          path: ["sheet"],
          message: "Nhập bộ giá riêng cho bảng ghi đè.",
        });
      }
      return;
    }
    if (!spec.type) {
      ctx.addIssue({ code: "custom", path: ["type"], message: "Chọn cách điều chỉnh giá." });
      return;
    }
    const value = spec.value ?? 0;
    if (spec.type === "percentage" && (value <= -100 || value > 1000)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Phần trăm điều chỉnh lớn hơn -100 và tối đa 1000.",
      });
    }
    if (spec.type === "fixed" && Math.abs(value) > 1e8) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Số tiền điều chỉnh quá lớn." });
    }
    if (value === 0) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Mức điều chỉnh phải khác 0." });
    }
  });

export const boardListQuery = zPage.extend({
  status: z.enum(["all", "active", "inactive"]).default("all"),
  q: z.string().trim().max(100).optional(),
  courtId: zId.optional(),
});

/** Dùng mẫu có sẵn: sao chép một lần, mặc định tắt; mẫu bắt buộc ngày thì phải có cả hai ngày */
export const boardPresetUseBody = z
  .object({
    partnerId: z.uuid().optional(),
    courtIds: z.array(zId).max(100).default([]),
    unitIds: z.array(zId).max(300).default([]),
    startDate: zDate.nullable().optional(),
    endDate: zDate.nullable().optional(),
    name: z.string().trim().min(2).max(255).optional(),
  })
  .refine((body) => !body.startDate || !body.endDate || body.startDate <= body.endDate, {
    message: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    path: ["endDate"],
  });

export const boardPreviewBody = z.object({ spec: boardSpecBody, boardId: zId.optional() });

export type BoardSpec = z.infer<typeof boardSpecBody>;
export type BoardListQuery = z.infer<typeof boardListQuery>;
export type BoardPresetUse = z.infer<typeof boardPresetUseBody>;
