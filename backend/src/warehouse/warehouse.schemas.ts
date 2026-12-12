import { z } from "zod";

const qty = z.number().min(0, "Số lượng không âm.").max(1_000_000_000);
const positiveQty = z
  .number()
  .gt(0, "Số lượng phải lớn hơn 0.")
  .max(1_000_000_000)
  .transform((value) => Math.round(value * 100) / 100);
const note = z.string().trim().max(255, "Tối đa 255 ký tự.").nullish();

/** Đơn vị tính hoặc nhóm vật tư (như WarehouseUnit, WarehouseCategory của 365sport) */
export const nameBody = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên.").max(150, "Tối đa 150 ký tự."),
});

/** Vật tư (như WarehouseItemForm): tồn kho chỉnh tay được nhưng mọi lần sửa đều ghi vào nhật ký điều chỉnh */
export const itemBody = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên vật tư.").max(255),
  sku: z.string().trim().max(100).nullish(),
  branchId: z.number().int().positive().nullish(),
  categoryId: z.number().int().positive().nullish(),
  unitId: z.number().int().positive({ message: "Chọn đơn vị tính." }),
  unitPrice: z.number().min(0).max(100_000_000_000).nullish(),
  quantity: qty.default(0),
  quantityInUse: qty.default(0),
  minQuantity: qty.default(0),
  description: z.string().trim().max(2000).nullish(),
  isActive: z.boolean().default(true),
});

export const itemListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  lowStock: z.enum(["1"]).optional(),
});

/** Phiếu nhập kho: ngày nhập luôn là lúc lưu phiếu, không cho khai ngày khác */
export const stockInBody = z.object({
  branchId: z.number().int().positive().nullish(),
  note: z.string().trim().max(2000).nullish(),
  items: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        quantity: positiveQty,
        unitPrice: z.number().min(0).max(100_000_000_000).default(0),
        note,
      }),
    )
    .min(1, "Thêm ít nhất một vật tư."),
});

export const STOCK_OUT_REASONS = {
  housekeeping: "Dọn dẹp / vệ sinh sân",
  guest_usage: "Sử dụng cho khách",
  damaged: "Hao hụt / hư hỏng",
  other: "Khác",
} as const;

export const stockOutBody = z.object({
  branchId: z.number().int().positive().nullish(),
  employeeId: z.number().int().positive().nullish(),
  issuedTo: z.string().trim().max(255).nullish(),
  note: z.string().trim().max(2000).nullish(),
  items: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        reason: z.enum(["housekeeping", "guest_usage", "damaged", "other"]).nullish(),
        quantity: positiveQty,
        note,
      }),
    )
    .min(1, "Thêm ít nhất một vật tư."),
});

/** Phiếu kiểm kê: số hệ thống lấy lúc lưu, tồn kho được chỉnh về đúng số đếm thực tế */
export const stockCheckBody = z.object({
  branchId: z.number().int().positive().nullish(),
  /** Ngày giờ kiểm kê (ISO); bỏ trống là lúc lưu. Không được ở tương lai */
  checkedAt: z.iso.datetime({ offset: true }).nullish(),
  note: z.string().trim().max(2000).nullish(),
  items: z
    .array(z.object({ itemId: z.number().int().positive(), actualQuantity: qty, note }))
    .min(1, "Thêm ít nhất một vật tư."),
});

/** Ca sau đếm lại các vật tư của phiếu kiểm kê; chỉ đối chiếu, không tự chỉnh tồn kho */
export const handoverBody = z.object({
  note: z.string().trim().max(2000).nullish(),
  items: z.array(z.object({ lineId: z.number().int().positive(), handoverQuantity: qty })).min(1),
});

export const documentListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  branchId: z.coerce.number().int().positive().optional(),
});

export type ItemBody = z.infer<typeof itemBody>;
export type StockInBody = z.infer<typeof stockInBody>;
export type StockOutBody = z.infer<typeof stockOutBody>;
export type StockCheckBody = z.infer<typeof stockCheckBody>;
export type HandoverBody = z.infer<typeof handoverBody>;
