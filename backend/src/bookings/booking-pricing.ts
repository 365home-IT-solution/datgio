import { apiError } from "../common/errors.js";
import type { PriceTableInput } from "../courts/court-pricing.js";
import { boardedAmount, boardedHourly, winningBoard, type BoardRule } from "./price-boards.js";

/** Bước đặt giờ: mọi khung giờ bắt đầu / kết thúc ở bội số của 30 phút */
export const SLOT_STEP = 30;
/** Thời lượng tối thiểu và tối đa của một khung giờ đặt */
export const MIN_DURATION = 60;
export const MAX_DURATION = 8 * 60;

/** "2026-11-29" → thứ 1..7 (Thứ 2 … Chủ nhật), tính theo lịch, không phụ thuộc múi giờ máy chủ */
export function weekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Bảng giá đã đọc từ DB, kèm id cột để chốt `price_column_id` vào khung giờ đã đặt */
export type PricingTable = {
  columns: { id: number; name: string; isBase: boolean }[];
  rows: {
    weekdays: number[];
    startMinute: number;
    endMinute: number;
    /** Nhãn khung giờ (vd "Ca sáng"), rỗng nếu chưa đặt */
    label: string | null;
    /** Giá theo id cột; cột không có ô thì vắng mặt */
    prices: Map<number, number>;
  }[];
  /** Các bảng giá nâng cao đang bật áp dụng cho sân chơi này; bảng thắng theo ngày được chọn khi báo giá */
  boards?: BoardRule[];
};

export type SlotQuote = {
  price: number;
  columnId: number;
  columnName: string;
};

/** Khoảng giờ đặt hợp lệ: bội số 30 phút, 1 đến 8 giờ; giờ kết thúc quá 1440 là khung giờ qua đêm (sang ngày hôm sau) */
export function assertSlotRange(startMinute: number, endMinute: number) {
  if (startMinute % SLOT_STEP !== 0 || endMinute % SLOT_STEP !== 0) {
    throw apiError(400, "slot_step_invalid", `Giờ đặt phải tròn ${SLOT_STEP} phút.`);
  }
  if (startMinute < 0 || startMinute >= 1440 || endMinute > 2880) {
    throw apiError(400, "slot_range_invalid", "Khung giờ không hợp lệ.");
  }
  const duration = endMinute - startMinute;
  if (duration < MIN_DURATION) {
    throw apiError(400, "slot_too_short", `Mỗi lần đặt tối thiểu ${MIN_DURATION / 60} giờ.`);
  }
  if (duration > MAX_DURATION) {
    throw apiError(400, "slot_too_long", `Mỗi khung giờ tối đa ${MAX_DURATION / 60} giờ.`);
  }
}

/**
 * Bảng giá thực sự áp dụng cho ngày `date`: nếu bảng giá nâng cao thắng của ngày đó ở chế độ ghi đè thì bộ giá riêng của
 * bảng thay hoàn toàn các hàng của sân chơi (cả giờ mở cửa); cột của bộ giá khớp theo tên với cột của sân (cột đầu ↔ cột
 * gốc), cột sân không có trong bộ giá sẽ lấy giá cột gốc. Còn lại trả nguyên bảng, kèm các bảng điều chỉnh.
 */
export function effectiveTable(table: PricingTable, date: string): PricingTable {
  const board = winningBoard(table.boards ?? [], date);
  if (!board || board.mode !== "override" || !board.sheet) return table;
  const base = table.columns.find((column) => column.isBase);
  if (!base) return table;
  const sheet = board.sheet;
  // Chỉ số cột của bộ giá → id cột của sân
  const columnIds = sheet.columns.map((name, index) =>
    index === 0
      ? base.id
      : (table.columns.find(
          (column) => !column.isBase && column.name.toLowerCase() === name.toLowerCase(),
        )?.id ?? null),
  );
  return {
    columns: table.columns,
    rows: sheet.rows.map((row) => ({
      weekdays: row.weekdays,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
      label: row.label ?? null,
      prices: new Map(
        row.prices.flatMap((price, index) => {
          const id = columnIds[index];
          return id !== null && price !== null ? [[id, price] as const] : [];
        }),
      ),
    })),
    boards: [],
  };
}

/**
 * Giá một khung giờ theo bảng giá: với mỗi hàng áp dụng cho thứ của ngày đặt, lấy giá (VND/giờ) của cột được chọn
 * nhân số phút giao nhau rồi cộng lại. Ô trống ở cột phụ thì dùng giá cột gốc ("Cố định") của hàng đó.
 * Nếu có bảng giá nâng cao thắng cho ngày đặt thì giá một giờ được điều chỉnh trước khi nhân số phút (xem `price-boards.ts`).
 * Khung giờ phải nằm trọn trong các hàng của bảng giá (ngoài giờ mở cửa thì báo lỗi). Kết quả làm tròn đến đồng.
 */
export function quoteSlot(
  table: PricingTable,
  date: string,
  startMinute: number,
  endMinute: number,
  columnId?: number | null,
): SlotQuote {
  assertSlotRange(startMinute, endMinute);
  table = effectiveTable(table, date);
  const base = table.columns.find((column) => column.isBase);
  if (!base) throw apiError(500, "price_table_invalid", "Bảng giá chưa có cột giá gốc.");
  const column = columnId ? table.columns.find((c) => c.id === columnId) : base;
  if (!column) throw apiError(400, "price_column_invalid", "Cột giá không thuộc bảng giá của sân.");

  const weekday = weekdayOf(date);
  const rows = table.rows
    .filter((row) => row.weekdays.includes(weekday))
    .sort((a, b) => a.startMinute - b.startMinute);
  // Bảng giá nâng cao thắng của ngày đặt (không cộng dồn nhiều bảng)
  const board = winningBoard(table.boards ?? [], date);

  let covered = startMinute;
  let total = 0;
  for (const row of rows) {
    const from = Math.max(row.startMinute, startMinute);
    const to = Math.min(row.endMinute, endMinute);
    if (from >= to) continue;
    // Các hàng không chồng nhau; khoảng trống giữa hai hàng nghĩa là ngoài giờ mở cửa
    if (from !== covered) break;
    const perHour = row.prices.get(column.id) ?? row.prices.get(base.id);
    if (perHour === undefined) break;
    total += boardedAmount(perHour, from, to, board);
    covered = to;
  }
  if (covered !== endMinute) {
    throw apiError(
      400,
      "outside_open_hours",
      "Khung giờ nằm ngoài giờ mở cửa hoặc chưa có giá của sân.",
    );
  }
  return { price: Math.round(total), columnId: column.id, columnName: column.name };
}

/** Các khoảng giờ có giá (giờ mở cửa) của một ngày, đã gộp hàng liền kề; dùng để dựng lưới giờ trống */
export function openSpans(table: PricingTable, date: string): { start: number; end: number }[] {
  table = effectiveTable(table, date);
  const weekday = weekdayOf(date);
  const rows = table.rows
    .filter((row) => row.weekdays.includes(weekday))
    .sort((a, b) => a.startMinute - b.startMinute);
  const spans: { start: number; end: number }[] = [];
  for (const row of rows) {
    const last = spans.at(-1);
    if (last && last.end === row.startMinute) last.end = row.endMinute;
    else spans.push({ start: row.startMinute, end: row.endMinute });
  }
  return spans;
}

/** Giá một giờ (cột gốc) tại phút `minute` của ngày `date`; null khi ngoài giờ mở cửa */
export function priceAt(table: PricingTable, date: string, minute: number): number | null {
  table = effectiveTable(table, date);
  const base = table.columns.find((column) => column.isBase);
  if (!base) return null;
  const weekday = weekdayOf(date);
  const row = table.rows.find(
    (r) => r.weekdays.includes(weekday) && r.startMinute <= minute && minute < r.endMinute,
  );
  const perHour = row?.prices.get(base.id);
  if (perHour === undefined) return null;
  return boardedHourly(perHour, minute, winningBoard(table.boards ?? [], date));
}

/** Nhãn khung giờ của hàng bảng giá chứa phút `minute` của ngày `date`; null khi chưa đặt nhãn hoặc ngoài giờ mở cửa */
export function labelAt(table: PricingTable, date: string, minute: number): string | null {
  table = effectiveTable(table, date);
  const weekday = weekdayOf(date);
  const row = table.rows.find(
    (r) => r.weekdays.includes(weekday) && r.startMinute <= minute && minute < r.endMinute,
  );
  return row?.label ?? null;
}

/** Hai khoảng [a1, a2) và [b1, b2) có giao nhau không */
export const overlaps = (a1: number, a2: number, b1: number, b2: number) => a1 < b2 && b1 < a2;

/** Phép trừ giá trị `PriceTableInput` không dùng ở đây; giữ kiểu để gọi nơi khác */
export type { PriceTableInput };

/**
 * Điều kiện Prisma: khung giờ `[start, end)` của `date` giao với một dòng đã lưu, kể cả dòng qua đêm của hôm trước
 * (chiếm đầu ngày này) và dòng của ngày mai khi khung giờ đang xét là qua đêm. Dòng lưu theo (ngày, phút từ 0 giờ).
 */
export function overlapWhere(date: string, start: number, end: number) {
  const day = new Date(`${date}T00:00:00Z`);
  const shift = (days: number) => {
    const copy = new Date(day);
    copy.setUTCDate(copy.getUTCDate() + days);
    return copy;
  };
  return {
    OR: [
      { slot_date: day, start_minute: { lt: end }, end_minute: { gt: start } },
      {
        slot_date: shift(-1),
        start_minute: { lt: end + 1440 },
        end_minute: { gt: start + 1440 },
      },
      ...(end > 1440
        ? [{ slot_date: shift(1), start_minute: { lt: end - 1440 }, end_minute: { gt: 0 } }]
        : []),
    ],
  };
}
