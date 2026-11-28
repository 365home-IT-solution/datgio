import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const priceLogQuery = z.object({
  courtId: z.coerce.number().int().positive().optional(),
  source: z.enum(["manual", "template", "board"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PriceLogQuery = z.infer<typeof priceLogQuery>;

export type PriceLogEntry = {
  courtId?: number | bigint | null;
  unitId?: number | bigint | null;
  boardId?: number | bigint | null;
  source: "manual" | "template" | "board";
  note?: string | null;
  oldSlots?: LoggedSlot[] | null;
  newSlots?: LoggedSlot[] | null;
  userId?: string | null;
};

/** Khung giờ và giá ghi trong nhật ký (như `old_slots` và `new_slots` của price_board_price_logs) */
export type LoggedSlot = {
  startMinute: number;
  endMinute: number;
  label?: string | null;
  price: number;
};

const clock = (minute: number) => {
  const m = minute > 1440 ? minute - 1440 : minute;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const slotKey = (slot: LoggedSlot) => `${clock(slot.startMinute)}-${clock(slot.endMinute)}`;
const money = (value: number) => `${value.toLocaleString("vi-VN")}đ`;

/** Tóm tắt một lần đổi giá bằng một câu tiếng Việt: khung giờ thêm, gỡ và khung đổi giá */
export function describePriceChange(
  before: LoggedSlot[] | null | undefined,
  after: LoggedSlot[] | null | undefined,
): string {
  const old = new Map((before ?? []).map((slot) => [slotKey(slot), slot.price]));
  const now = new Map((after ?? []).map((slot) => [slotKey(slot), slot.price]));
  const added = [...now.keys()].filter((key) => !old.has(key));
  const removed = [...old.keys()].filter((key) => !now.has(key));
  const changed = [...now.entries()].filter(
    ([key, price]) => old.has(key) && old.get(key) !== price,
  );
  const parts: string[] = [];
  if (added.length) parts.push(`Thêm ${added.length} khung giờ`);
  if (removed.length) parts.push(`Gỡ ${removed.length} khung giờ`);
  for (const [key, price] of changed.slice(0, 3)) {
    parts.push(`${key}: ${money(old.get(key)!)} → ${money(price)}`);
  }
  if (changed.length > 3) parts.push(`và ${changed.length - 3} khung đổi giá khác`);
  return parts.length ? `${parts.join("; ")}.` : "Đổi giá hoặc giờ của khung giờ.";
}

/** Nhật ký đổi giá (price_board_price_logs của 365sport): chỉ ghi khi giá hoặc khung giờ thật sự đổi */
@Injectable()
export class PriceLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ghi một dòng; với `manual`/`template` bỏ qua nếu khung giờ và giá trước và sau giống hệt nhau */
  async record(entry: PriceLogEntry): Promise<void> {
    const before = entry.oldSlots ?? null;
    const after = entry.newSlots ?? null;
    if (entry.source !== "board" && JSON.stringify(before) === JSON.stringify(after)) return;
    await this.prisma.court_price_logs.create({
      data: {
        court_id: entry.courtId == null ? null : BigInt(entry.courtId),
        unit_id: entry.unitId == null ? null : BigInt(entry.unitId),
        board_id: entry.boardId == null ? null : BigInt(entry.boardId),
        source: entry.source,
        note: entry.note ?? (entry.source === "board" ? null : describePriceChange(before, after)),
        old_slots: (before ?? undefined) as Prisma.InputJsonValue | undefined,
        new_slots: (after ?? undefined) as Prisma.InputJsonValue | undefined,
        changed_by: entry.userId ?? null,
      },
    });
  }

  async list(query: PriceLogQuery) {
    const where: Prisma.court_price_logsWhereInput = {
      ...(query.courtId && { court_id: BigInt(query.courtId) }),
      ...(query.source && { source: query.source }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.court_price_logs.count({ where }),
      this.prisma.court_price_logs.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    const courtIds = [...new Set(rows.flatMap((row) => (row.court_id ? [row.court_id] : [])))];
    const unitIds = [...new Set(rows.flatMap((row) => (row.unit_id ? [row.unit_id] : [])))];
    const [courts, units] = await Promise.all([
      this.prisma.courts.findMany({
        where: { id: { in: courtIds } },
        select: { id: true, name: true },
      }),
      this.prisma.court_units.findMany({
        where: { id: { in: unitIds } },
        select: { id: true, name: true },
      }),
    ]);
    const courtName = new Map(courts.map((court) => [court.id, court.name]));
    const unitName = new Map(units.map((unit) => [unit.id, unit.name]));
    return {
      total,
      items: rows.map((row) => ({
        id: Number(row.id),
        source: row.source as "manual" | "template" | "board",
        courtId: row.court_id === null ? null : Number(row.court_id),
        courtName: row.court_id ? (courtName.get(row.court_id) ?? null) : null,
        unitId: row.unit_id === null ? null : Number(row.unit_id),
        unitName: row.unit_id ? (unitName.get(row.unit_id) ?? null) : null,
        boardId: row.board_id === null ? null : Number(row.board_id),
        note: row.note,
        /** Người đổi: null là hệ thống tự thực hiện */
        changedBy: row.changed_by,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }
}
