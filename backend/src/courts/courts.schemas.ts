import { z } from "zod";
import { zId, zPage, zText } from "../common/values.js";
import { tiersSchema } from "../bookings/booking-cancellation.js";
import { MAX_UNITS, unitSchema } from "./court-slots.js";

const zName = (label: string) =>
  z.string().trim().min(2, `Vui lòng nhập ${label}.`).max(255, "Tối đa 255 ký tự.");
const zMoney = z.number().min(0, "Không được âm.").max(1e12, "Số tiền quá lớn.");
const zSort = z.number().int().min(0).max(100_000);

export const categoryBody = z.object({
  name: zName("tên danh mục"),
  icon: zText(255),
  /** Id ảnh trong thư viện media (tuỳ chọn). Thêm: bỏ trống = không có ảnh. Sửa: bỏ trống = giữ ảnh, null = bỏ ảnh */
  imageId: zId.nullable().optional(),
  description: zText(5000),
  isActive: z.boolean(),
  /** Sân ngoài trời: áp dụng chính sách thời tiết (hoàn tiền hoặc đổi lịch khi mưa) */
  isOutdoor: z.boolean().optional(),
  sortOrder: zSort,
});

export const amenityBody = z.object({
  name: zName("tên tiện ích"),
  icon: zText(255),
  isActive: z.boolean(),
  sortOrder: zSort,
});

export const serviceBody = z.object({
  name: zName("tên dịch vụ"),
  description: zText(2000),
  price: zMoney,
  unit: zText(50),
  isActive: z.boolean(),
  sortOrder: zSort,
  /** Vật tư trong kho cho thuê kèm dịch vụ này (thuê vợt, giày...); trống là dịch vụ thường */
  warehouseItemId: z.number().int().positive().nullish(),
});

/** Ảnh của sân: thứ tự trong mảng = thứ tự hiện, ảnh đầu là ảnh bìa */
const courtPhoto = z.object({
  id: zId,
  altText: zText(255),
  title: zText(255),
  caption: zText(2000),
});

export const courtBody = z.object({
  name: zName("tên sân"),
  sportCategoryId: zId,
  /** Đối tác sở hữu sân (chi nhánh); null = chưa gán. Sửa: bỏ trống = giữ nguyên */
  partnerId: z.string().uuid("Mã đối tác không hợp lệ.").nullable().optional(),
  /** Mốc hoàn tiền khi khách huỷ: [{hoursBefore, refundPercent}]; null = mặc định 70%. Sửa: bỏ trống = giữ nguyên */
  cancellationTiers: tiersSchema.nullable().optional(),
  shortDescription: zText(500),
  description: zText(20_000),
  /** Tỉnh/Thành phố, Phường/Xã hiện hành (provinces.open-api.vn v2); bỏ trống khi sửa = giữ nguyên */
  provinceCode: z.number().int().positive().nullable().optional(),
  provinceName: zText(100).optional(),
  wardCode: z.number().int().positive().nullable().optional(),
  wardName: zText(100).optional(),
  address: zText(255),
  /** Liên hệ và giới thiệu: wifi, hotline, link bản đồ, video (YouTube...) */
  wifi: zText(100).optional(),
  hotline: zText(255).optional(),
  mapUrl: zText(255).optional(),
  videoUrl: z
    .string()
    .trim()
    .max(1000)
    .url("Đường dẫn video không hợp lệ.")
    .nullish()
    .or(z.literal(""))
    .transform((v) => v || null)
    .optional(),
  videoRatio: z.enum(["16:9", "9:16", "4:3"]).nullable().optional(),
  videoTitle: zText(200).optional(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  sortOrder: zSort,
  amenityIds: z.array(zId).max(100),
  services: z.array(z.object({ serviceId: zId, priceOverride: zMoney.nullable() })).max(100),
  photos: z.array(courtPhoto).max(50),
  /** Sân chơi (Sân 1 … Sân N) kèm khung giờ và giá; sân chơi không còn trong danh sách bị xoá */
  units: z
    .array(unitSchema)
    .min(1, "Cần ít nhất một sân chơi.")
    .max(MAX_UNITS, `Tối đa ${MAX_UNITS} sân chơi.`),
});

export const courtQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  categoryId: zId.optional(),
  /** Lọc theo đối tác; `none` = sân chưa gán đối tác */
  partnerId: z.union([z.string().uuid(), z.literal("none")]).optional(),
  status: z.enum(["active", "hidden"]).optional(),
});

export type CategoryInput = z.infer<typeof categoryBody>;
export type AmenityInput = z.infer<typeof amenityBody>;
export type ServiceInput = z.infer<typeof serviceBody>;
export type CourtInput = z.infer<typeof courtBody>;
export type CourtFilter = z.infer<typeof courtQuery>;
