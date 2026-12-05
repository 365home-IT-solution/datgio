import { z } from "zod";

/** Thêm hoặc sửa hạng thành viên (như MembershipTierResource của 365sport) */
export const tierBody = z
  .object({
    name: z.string().trim().min(1, "Vui lòng nhập tên hạng.").max(100),
    description: z.string().trim().max(500).nullish(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Màu phải dạng #RRGGBB.")
      .default("#6B7280"),
    sortOrder: z.number().int().min(0).max(1000).default(0),
    minSpending: z.number().int().min(0).max(100_000_000_000),
    welcomeCoupon: z.object({
      prefix: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9]{0,20}$/, "Tiền tố chỉ gồm chữ và số, tối đa 20 ký tự.")
        .nullish(),
      type: z.enum(["percentage", "fixed"]).default("percentage"),
      value: z.number().int().min(0).max(100_000_000).default(0),
      days: z.number().int().min(0).max(3650).default(30),
      usageLimit: z.number().int().min(1).max(1000).nullable().default(1),
    }),
    /** Mã giảm giá có sẵn gắn thêm cho hạng: mọi khách giữ hạng được phát các mã này */
    couponIds: z.array(z.number().int().positive()).max(50, "Tối đa 50 mã.").default([]),
    isActive: z.boolean().default(true),
  })
  .refine((tier) => tier.welcomeCoupon.type !== "percentage" || tier.welcomeCoupon.value <= 100, {
    message: "Mã giảm theo phần trăm không quá 100.",
    path: ["welcomeCoupon", "value"],
  });

export const tierAssignBody = z.object({ tierId: z.number().int().positive() });

/** Admin cộng (số dương) hoặc trừ (số âm) điểm cho khách */
export const pointsAdjustBody = z.object({
  points: z.number().int().min(-1_000_000).max(1_000_000),
  note: z.string().trim().min(1, "Vui lòng nhập lý do.").max(255),
});

/** Khách đổi điểm lấy mã giảm giá */
export const redeemBody = z.object({ points: z.number().int().min(1).max(1_000_000) });

export type TierBody = z.infer<typeof tierBody>;
