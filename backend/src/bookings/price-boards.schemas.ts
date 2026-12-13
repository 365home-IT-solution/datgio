import { z } from "zod";
import { zId, zPage, zText } from "../common/values.js";
import { zDate } from "./bookings.schemas.js";

/**
 * Bảng giá nâng cao: phạm vi (sân chơi, chi nhánh hoặc đối tác), khoảng ngày, thứ, độ ưu tiên và cách điều chỉnh giá
 * (% hoặc số tiền, tuỳ chọn chỉ các khung giờ chỉ định). Bỏ trống ngày nghĩa là không giới hạn; bỏ trống thứ nghĩa là mọi ngày.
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
    type: z.enum(["percentage", "fixed"], "Chọn cách điều chỉnh giá."),
    value: z.number().min(-1e9).max(1e9),
    /** Chỉ điều chỉnh các khung giờ này (mã khung giờ); bỏ trống = mọi khung giờ */
    timeslotIds: z.array(zId).max(200).nullable().optional(),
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
    if (spec.type === "percentage" && (spec.value <= -100 || spec.value > 1000)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Phần trăm điều chỉnh lớn hơn -100 và tối đa 1000.",
      });
    }
    if (spec.type === "fixed" && Math.abs(spec.value) > 1e8) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Số tiền điều chỉnh quá lớn." });
    }
    if (spec.value === 0) {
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

/**
 * Tạo bảng giá từ mẫu giá (`create-board` của 365sport): bảng mang bộ giá của mẫu, thay giá các khung giờ có trong mẫu cho sân
 * chơi hoặc chi nhánh đã chọn trong những ngày bảng thắng. Mặc định bật.
 */
export const boardFromTemplateBody = z
  .object({
    name: z.string().trim().min(2).max(255).optional(),
    note: zText(1000).optional(),
    courtIds: z.array(zId).max(100).default([]),
    unitIds: z.array(zId).max(300).default([]),
    startDate: zDate.nullable().optional(),
    endDate: zDate.nullable().optional(),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable().optional(),
    priority: z.number().int().min(0).max(100).default(0),
    isActive: z.boolean().default(true),
  })
  .refine((body) => body.courtIds.length + body.unitIds.length > 0, {
    message: "Chọn ít nhất một chi nhánh hoặc sân chơi.",
    path: ["courtIds"],
  })
  .refine((body) => !body.startDate || !body.endDate || body.startDate <= body.endDate, {
    message: "Ngày kết thúc phải từ ngày bắt đầu trở đi.",
    path: ["endDate"],
  });

export const boardPreviewBody = z.object({ spec: boardSpecBody, boardId: zId.optional() });

export type BoardSpec = z.infer<typeof boardSpecBody>;
export type BoardListQuery = z.infer<typeof boardListQuery>;
export type BoardFromTemplate = z.infer<typeof boardFromTemplateBody>;
export type BoardPresetUse = z.infer<typeof boardPresetUseBody>;
