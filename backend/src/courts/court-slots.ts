import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { zId, zText } from "../common/values.js";
import { bulkRulesSchema, fullBookingRuleSchema } from "../bookings/booking-discounts.js";

/** Số sân chơi tối đa của một sân thể thao */
export const MAX_UNITS = 50;
/** Số khung giờ tối đa của một sân chơi */
export const MAX_UNIT_SLOTS = 48;

const zPrice = z
  .number()
  .int("Giá là số nguyên.")
  .min(0, "Giá không được âm.")
  .max(1e12, "Số tiền quá lớn.");
const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ.");

/**
 * Khung giờ của một sân chơi (như `room_time_slots` của 365sport): giờ bắt đầu, giờ kết thúc (phút từ 0 giờ, quá 1440 là khung
 * qua đêm, kết thúc ở ngày hôm sau), nhãn tuỳ chọn và MỘT giá cho cả khung. Khách đặt đúng khung này, không đặt giờ tự do.
 */
export const unitSlotSchema = z
  .object({
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(2880),
    /** Nhãn khung giờ (vd "Ca sáng"), tuỳ chọn; để trống thì lưu null */
    label: zText(100, "Nhãn tối đa 100 ký tự.").optional(),
    price: zPrice,
    /** Các ngày bị chặn của khung (YYYY-MM-DD); bỏ trống khi sửa = giữ nguyên */
    blockedDates: z.array(zDate).max(1000).optional(),
  })
  .refine((slot) => slot.startMinute < slot.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  })
  .refine((slot) => slot.endMinute - slot.startMinute <= 24 * 60, {
    message: "Một khung giờ tối đa 24 giờ.",
    path: ["endMinute"],
  });

export const unitSlotsSchema = z
  .array(unitSlotSchema)
  .max(MAX_UNIT_SLOTS, `Tối đa ${MAX_UNIT_SLOTS} khung giờ.`)
  .superRefine((slots, ctx) => {
    const seen = new Set<string>();
    slots.forEach((slot, index) => {
      const key = `${slot.startMinute}-${slot.endMinute}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "startMinute"],
          message: "Hai khung giờ trùng giờ bắt đầu và kết thúc.",
        });
      }
      seen.add(key);
    });
  });

/** Sân chơi kèm các khung giờ và giá. Có `id` là sân chơi đã lưu (giữ id để đặt giờ về sau không mất liên kết) */
export const unitSchema = z.object({
  id: zId.optional(),
  name: z.string().trim().min(1, "Nhập tên sân chơi.").max(255, "Tối đa 255 ký tự."),
  slots: unitSlotsSchema,
  /** Giảm khi đặt đủ mọi khung giờ trong ngày: "10%" hoặc số tiền; null là không giảm */
  fullBookingDiscount: fullBookingRuleSchema.nullable().optional(),
  /** Giảm theo số khung giờ đặt (đạt mức nào hưởng mức đó) */
  bulkDiscountRules: bulkRulesSchema.optional(),
});

export type UnitSlotInput = z.infer<typeof unitSlotSchema>;
export type UnitInput = z.infer<typeof unitSchema>;

/** Khung giờ của sân chơi đọc từ DB: `id` là mã khung giờ (court_time_slots) */
export type UnitSlot = {
  id: number;
  startMinute: number;
  endMinute: number;
  label: string | null;
  price: number;
  blockedDates: string[];
};

export const formatClock = (minute: number): string => {
  const wrapped = minute > 1440 ? minute - 1440 : minute;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};

/** Tên khung giờ mặc định "07:00 - 09:00" (kèm "(Qua đêm)" khi sang ngày hôm sau) */
export const slotName = (slot: { startMinute: number; endMinute: number }): string =>
  `${formatClock(slot.startMinute)} - ${formatClock(slot.endMinute)}${slot.endMinute > 1440 ? " (Qua đêm)" : ""}`;

/** Kiểm tra danh sách sân chơi (những điều zod từng trường không kiểm được) */
export function assertUnits(units: UnitInput[]) {
  const names = units.map((unit) => unit.name.toLowerCase());
  if (new Set(names).size !== names.length) {
    throw apiError(400, "duplicate_unit_name", "Tên sân chơi bị trùng.");
  }
  const ids = units.flatMap((unit) => (unit.id ? [unit.id] : []));
  if (new Set(ids).size !== ids.length) {
    throw apiError(400, "duplicate_unit", "Có sân chơi bị trùng.");
  }
}

/**
 * Tìm hoặc tạo khung giờ dùng chung cho một cặp giờ (như `RoomSlotRandomizer` của 365sport): dùng lại khung hệ thống trùng
 * giờ, rồi khung của đối tác, chưa có thì tạo khung của đối tác (hoặc khung hệ thống khi sân chưa gán đối tác).
 */
export async function ensureTimeSlot(
  tx: Prisma.TransactionClient,
  partnerId: string | null,
  slot: { startMinute: number; endMinute: number; label?: string | null },
  now: Date,
): Promise<bigint> {
  const found =
    (await tx.court_time_slots.findFirst({
      where: { partner_id: null, start_minute: slot.startMinute, end_minute: slot.endMinute },
      select: { id: true },
    })) ??
    (partnerId
      ? await tx.court_time_slots.findFirst({
          where: {
            partner_id: partnerId,
            start_minute: slot.startMinute,
            end_minute: slot.endMinute,
          },
          select: { id: true },
        })
      : null);
  if (found) return found.id;
  const created = await tx.court_time_slots.create({
    data: {
      partner_id: partnerId,
      start_minute: slot.startMinute,
      end_minute: slot.endMinute,
      label: slot.label ?? null,
      created_at: now,
      updated_at: now,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Ghi lại các khung giờ của một sân chơi theo danh sách mới: khung không còn trong danh sách bị gỡ, khung đã có chỉ đổi giá và
 * nhãn (giữ các ngày đã chặn nếu input không gửi), khung mới được thêm.
 */
export async function writeUnitSlots(
  tx: Prisma.TransactionClient,
  unitId: bigint,
  partnerId: string | null,
  slots: UnitSlotInput[],
  now: Date,
) {
  const existing = await tx.court_unit_slots.findMany({
    where: { unit_id: unitId },
    include: { court_time_slots: { select: { start_minute: true, end_minute: true } } },
  });
  const keyOf = (start: number, end: number) => `${start}-${end}`;
  const byKey = new Map(
    existing.map((row) => [
      keyOf(row.court_time_slots.start_minute, row.court_time_slots.end_minute),
      row,
    ]),
  );
  const wanted = new Set(slots.map((slot) => keyOf(slot.startMinute, slot.endMinute)));
  const drop = existing.filter(
    (row) => !wanted.has(keyOf(row.court_time_slots.start_minute, row.court_time_slots.end_minute)),
  );
  if (drop.length > 0) {
    await tx.court_unit_slots.deleteMany({ where: { id: { in: drop.map((row) => row.id) } } });
  }
  for (const slot of slots) {
    const have = byKey.get(keyOf(slot.startMinute, slot.endMinute));
    if (have) {
      await tx.court_unit_slots.update({
        where: { id: have.id },
        data: {
          price: slot.price,
          ...(slot.blockedDates ? { blocked_dates: slot.blockedDates } : {}),
          updated_at: now,
        },
      });
      continue;
    }
    const slotId = await ensureTimeSlot(tx, partnerId, slot, now);
    await tx.court_unit_slots.create({
      data: {
        unit_id: unitId,
        time_slot_id: slotId,
        price: slot.price,
        blocked_dates: slot.blockedDates ?? [],
        created_at: now,
        updated_at: now,
      },
    });
  }
}

export const UNIT_SLOTS_INCLUDE = {
  court_unit_slots: {
    include: { court_time_slots: true },
  },
} satisfies Prisma.court_unitsInclude;

type UnitWithSlots = Prisma.court_unitsGetPayload<{ include: typeof UNIT_SLOTS_INCLUDE }>;

/** Khung giờ của sân chơi đọc từ DB, xếp theo giờ bắt đầu */
export function toUnitSlots(unit: UnitWithSlots): UnitSlot[] {
  return unit.court_unit_slots
    .map((row) => ({
      id: Number(row.time_slot_id),
      startMinute: row.court_time_slots.start_minute,
      endMinute: row.court_time_slots.end_minute,
      label: row.court_time_slots.label,
      price: Number(row.price),
      blockedDates: Array.isArray(row.blocked_dates) ? (row.blocked_dates as string[]) : [],
    }))
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
}
