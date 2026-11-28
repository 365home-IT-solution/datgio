import { priceTableSchema, type PriceTableInput } from "../courts/court-pricing.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import {
  maskToBoardWeekdays,
  type AdjustmentType,
  type BoardRange,
  type BoardRule,
  type BoardScope,
} from "./price-boards.js";

export const BOARD_INCLUDE = {
  court_price_board_targets: true,
} satisfies Prisma.court_price_boardsInclude;

export type BoardRow = Prisma.court_price_boardsGetPayload<{ include: typeof BOARD_INCLUDE }>;

const dateText = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

/** Các khoảng giờ lưu dạng JSON → mảng đã kiểm tra; không hợp lệ thì coi như không giới hạn */
export function parseRanges(value: unknown): BoardRange[] | null {
  if (!Array.isArray(value)) return null;
  const ranges = value.flatMap((item) => {
    const range = item as { startMinute?: unknown; endMinute?: unknown };
    return typeof range?.startMinute === "number" &&
      typeof range?.endMinute === "number" &&
      range.startMinute < range.endMinute
      ? [{ startMinute: range.startMinute, endMinute: range.endMinute }]
      : [];
  });
  return ranges.length > 0 ? ranges : null;
}

/** Bộ giá riêng lưu dạng JSON → bảng giá đã kiểm tra; không hợp lệ thì coi như không có */
export function parseSheet(value: unknown): PriceTableInput | null {
  const parsed = priceTableSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function toBoardRule(row: BoardRow): BoardRule {
  const mode = row.pricing_mode === "override" ? "override" : "adjust";
  return {
    id: Number(row.id),
    name: row.name,
    scope: row.scope as BoardScope,
    priority: row.priority,
    startDate: dateText(row.start_date),
    endDate: dateText(row.end_date),
    weekdays: maskToBoardWeekdays(row.weekdays),
    mode,
    type: row.adjustment_type as AdjustmentType,
    value: Number(row.adjustment_value),
    ranges: parseRanges(row.ranges),
    // Bảng ghi đè mà bộ giá hỏng thì chuyển về bảng điều chỉnh vô hiệu (không đổi giá) thay vì làm hỏng báo giá
    sheet: mode === "override" ? parseSheet(row.sheet) : null,
  };
}

export type BoardUnit = { id: bigint; courtId: bigint; partnerId: string | null };

/**
 * Các bảng giá nâng cao đang bật áp dụng cho từng sân chơi: phạm vi sân chơi khớp theo sân chơi, chi nhánh khớp theo
 * chi nhánh của sân chơi, đối tác khớp theo đối tác của chi nhánh. `excludeId` bỏ một bảng (khi xem trước bảng đang sửa),
 * `includeInactive` lấy cả bảng đang tắt.
 */
export async function loadBoardRules(
  prisma: PrismaService,
  units: BoardUnit[],
  options: { excludeId?: bigint; includeInactive?: boolean } = {},
): Promise<Map<bigint, BoardRule[]>> {
  const result = new Map<bigint, BoardRule[]>(units.map((unit) => [unit.id, []]));
  if (units.length === 0) return result;
  const unitIds = units.map((unit) => unit.id);
  const courtIds = [...new Set(units.map((unit) => unit.courtId))];
  const partnerIds = [
    ...new Set(units.flatMap((unit) => (unit.partnerId ? [unit.partnerId] : []))),
  ];
  const rows = await prisma.court_price_boards.findMany({
    where: {
      ...(options.includeInactive ? {} : { is_active: true }),
      ...(options.excludeId ? { id: { not: options.excludeId } } : {}),
      OR: [
        { court_price_board_targets: { some: { unit_id: { in: unitIds } } } },
        { court_price_board_targets: { some: { court_id: { in: courtIds } } } },
        ...(partnerIds.length > 0 ? [{ scope: "partner", partner_id: { in: partnerIds } }] : []),
      ],
    },
    include: BOARD_INCLUDE,
  });
  for (const row of rows) {
    const rule = toBoardRule(row);
    for (const unit of units) {
      const applies =
        row.scope === "units"
          ? row.court_price_board_targets.some((target) => target.unit_id === unit.id)
          : row.scope === "courts"
            ? row.court_price_board_targets.some((target) => target.court_id === unit.courtId)
            : row.partner_id !== null && row.partner_id === unit.partnerId;
      if (applies) result.get(unit.id)?.push(rule);
    }
  }
  return result;
}
