import type { Prisma } from "../generated/prisma/client.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import {
  maskToBoardWeekdays,
  type AdjustmentType,
  type BoardRule,
  type BoardScope,
} from "./price-boards.js";

export const BOARD_INCLUDE = {
  court_price_board_targets: true,
  court_price_board_prices: true,
} satisfies Prisma.court_price_boardsInclude;

export type BoardRow = Prisma.court_price_boardsGetPayload<{ include: typeof BOARD_INCLUDE }>;

const dateText = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

/** Mã khung giờ lưu dạng JSON → danh sách số; rỗng hoặc sai dạng thì coi như mọi khung giờ */
export function parseSlotIds(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.flatMap((item) =>
    Number.isInteger(item) && (item as number) > 0 ? [item as number] : [],
  );
  return ids.length > 0 ? ids : null;
}

export function toBoardRule(row: BoardRow): BoardRule {
  return {
    id: Number(row.id),
    name: row.name,
    scope: row.scope as BoardScope,
    priority: row.priority,
    startDate: dateText(row.start_date),
    endDate: dateText(row.end_date),
    weekdays: maskToBoardWeekdays(row.weekdays),
    type: row.adjustment_type as AdjustmentType,
    value: Number(row.adjustment_value),
    slotIds: parseSlotIds(row.timeslot_ids),
    sheet:
      row.court_price_board_prices.length > 0
        ? Object.fromEntries(
            row.court_price_board_prices.map((item) => [
              Number(item.time_slot_id),
              Number(item.price),
            ]),
          )
        : null,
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
