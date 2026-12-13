import { randomBytes } from "node:crypto";
import { z } from "zod";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * ULID (26 ký tự, sắp theo thời gian) cho `rooms.id` (`char(26)`, giống Laravel `HasUlids`).
 * Tự viết vài dòng thay vì thêm package `ulid`.
 */
export function newUlid(now = Date.now()): string {
  let time = "";
  let ms = now;
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[ms % 32] + time;
    ms = Math.floor(ms / 32);
  }
  const bytes = randomBytes(16);
  let random = "";
  for (let i = 0; i < 16; i++) random += CROCKFORD[bytes[i] % 32];
  return time + random;
}

/** "Phòng Đôi Hướng Biển" → "phong-doi-huong-bien" */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

/** Cột `time` của Postgres (Prisma trả Date 1970-01-01) ↔ "HH:MM" */
export const timeToText = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(11, 16) : null;

export const textToTime = (value: string | null | undefined): Date | null | undefined =>
  value === undefined ? undefined : value === null ? null : new Date(`1970-01-01T${value}:00Z`);

/** BigInt / Decimal của Prisma → number cho JSON */
export const num = (value: { toString(): string } | bigint | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/* ---------------- Kiểm tra dữ liệu dùng chung (zod) ---------------- */

export const zTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ có dạng HH:MM, ví dụ 14:00.")
  .nullable();

export const zText = (max: number, message?: string) =>
  z
    .string()
    .trim()
    .max(max, message ?? `Tối đa ${max} ký tự.`)
    .transform((value) => value || null)
    .nullable();

export const zId = z.coerce.number().int().positive();

/** Query `?page=&limit=` */
export const zPage = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
