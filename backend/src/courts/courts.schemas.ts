import { z } from "zod";
import { zId, zPage, zText, zTime } from "../rooms/values.js";

/** Mặt sân (khớp ràng buộc CHECK `courts_surface_check`) */
export const COURT_SURFACES = [
  "artificial_grass",
  "natural_grass",
  "hard",
  "carpet",
  "concrete",
  "wood",
  "clay",
  "sand",
  "other",
] as const;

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
  branchId: zId.nullable(),
  shortDescription: zText(500),
  description: zText(20_000),
  lengthM: z.number().positive("Phải lớn hơn 0.").max(1000).nullable(),
  widthM: z.number().positive("Phải lớn hơn 0.").max(1000).nullable(),
  surface: z.enum(COURT_SURFACES, "Mặt sân không hợp lệ.").nullable(),
  isIndoor: z.boolean(),
  capacity: z.number().int().min(1, "Tối thiểu 1 người.").max(1000).nullable(),
  pricePerHour: zMoney,
  peakPricePerHour: zMoney.nullable(),
  weekendPricePerHour: zMoney.nullable(),
  openTime: zTime,
  closeTime: zTime,
  address: zText(255),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  mapUrl: zText(255),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  sortOrder: zSort,
  amenityIds: z.array(zId).max(100),
  services: z.array(z.object({ serviceId: zId, priceOverride: zMoney.nullable() })).max(100),
  photos: z.array(courtPhoto).max(50),
});

export const courtQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  categoryId: zId.optional(),
  branchId: zId.optional(),
  status: z.enum(["active", "hidden"]).optional(),
});

export type CategoryInput = z.infer<typeof categoryBody>;
export type AmenityInput = z.infer<typeof amenityBody>;
export type ServiceInput = z.infer<typeof serviceBody>;
export type CourtInput = z.infer<typeof courtBody>;
export type CourtFilter = z.infer<typeof courtQuery>;
