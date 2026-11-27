import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { PriceTableInput } from "./court-pricing.js";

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
  oldTable?: PriceTableInput | null;
  newTable?: PriceTableInput | null;
  userId?: string | null;
};

/** Giá gốc (cột đầu) thấp nhất và cao nhất của một bảng giá, để tóm tắt thay đổi */
function baseRange(table: PriceTableInput | null | undefined): [number, number] | null {
  const prices = (table?.rows ?? []).flatMap((row) =>
    row.prices[0] === null ? [] : [row.prices[0]],
  );
  return prices.length ? [Math.min(...prices), Math.max(...prices)] : null;
}

const money = (value: number) => `${value.toLocaleString("vi-VN")}đ`;

/** Tóm tắt một lần đổi bảng giá bằng một câu tiếng Việt */
export function describePriceChange(
  before: PriceTableInput | null | undefined,
  after: PriceTableInput | null | undefined,
): string {
  if (!before && after) return `Tạo bảng giá (${after.rows.length} khung giờ).`;
  if (before && !after) return "Xoá bảng giá.";
  const parts: string[] = [];
  if (before && after) {
    if (before.rows.length !== after.rows.length) {
      parts.push(`Khung giờ ${before.rows.length} → ${after.rows.length}`);
    }
    if (before.columns.join("|") !== after.columns.join("|")) {
      parts.push(`Cột giá ${before.columns.length} → ${after.columns.length}`);
    }
    const a = baseRange(before);
    const b = baseRange(after);
    if (a && b && (a[0] !== b[0] || a[1] !== b[1])) {
      parts.push(`Giá gốc ${money(a[0])} - ${money(a[1])} → ${money(b[0])} - ${money(b[1])}`);
    }
  }
  return parts.length ? `${parts.join("; ")}.` : "Đổi giá hoặc giờ trong bảng giá.";
}

/** Nhật ký đổi giá (price_board_price_logs của 365sport): chỉ ghi khi bảng giá thật sự đổi */
@Injectable()
export class PriceLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ghi một dòng; với `manual`/`template` bỏ qua nếu bảng giá trước và sau giống hệt nhau */
  async record(entry: PriceLogEntry): Promise<void> {
    const before = entry.oldTable ?? null;
    const after = entry.newTable ?? null;
    if (entry.source !== "board" && JSON.stringify(before) === JSON.stringify(after)) return;
    await this.prisma.court_price_logs.create({
      data: {
        court_id: entry.courtId == null ? null : BigInt(entry.courtId),
        unit_id: entry.unitId == null ? null : BigInt(entry.unitId),
        board_id: entry.boardId == null ? null : BigInt(entry.boardId),
        source: entry.source,
        note: entry.note ?? (entry.source === "board" ? null : describePriceChange(before, after)),
        old_table: (before ?? undefined) as Prisma.InputJsonValue | undefined,
        new_table: (after ?? undefined) as Prisma.InputJsonValue | undefined,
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
