import type { PriceTable } from "@/types/admin";
import { fromNumber, toAmount } from "./format";

/** Tên cột giá gốc: luôn có, luôn đứng đầu bảng giá, không xoá hay đổi tên được */
export const BASE_COLUMN = "Cố định";

/** Thứ trong tuần theo số lưu ở backend: 1 = Thứ 2 … 7 = Chủ nhật */
export const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** Hàng bảng giá đang soạn: giờ và giá là chuỗi như trong ô nhập; `key` để React nhận ra hàng khi thêm/xoá */
export type PriceRowDraft = {
  key: string;
  weekdays: number[];
  start: string;
  end: string;
  prices: string[];
};

export type PriceTableDraft = { columns: string[]; rows: PriceRowDraft[] };

let counter = 0;
const newKey = () => `row-${++counter}`;

export const emptyRow = (
  columns: number,
  patch: Partial<Pick<PriceRowDraft, "weekdays" | "start" | "end">> = {},
): PriceRowDraft => ({
  key: newKey(),
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  start: "06:00",
  end: "22:00",
  prices: Array.from({ length: columns }, () => ""),
  ...patch,
});

/** Bảng giá mới: một cột "Cố định" và một khung giờ cả tuần */
export const emptyPriceTable = (): PriceTableDraft => ({
  columns: [BASE_COLUMN],
  rows: [emptyRow(1)],
});

export const cloneDraft = (draft: PriceTableDraft): PriceTableDraft => ({
  columns: [...draft.columns],
  rows: draft.rows.map((row) => ({
    ...row,
    key: newKey(),
    weekdays: [...row.weekdays],
    prices: [...row.prices],
  })),
});

const toClock = (minute: number): string => {
  const m = minute >= 1440 ? 0 : minute;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export function toDraft(table: PriceTable): PriceTableDraft {
  return {
    columns: [...table.columns],
    rows: table.rows.map((row) => ({
      key: newKey(),
      weekdays: [...row.weekdays],
      start: toClock(row.startMinute),
      end: toClock(row.endMinute),
      prices: row.prices.map(fromNumber),
    })),
  };
}

const toMinutes = (clock: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(clock);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * Bảng giá đang soạn → dữ liệu gửi API, hoặc `error` tiếng Việt nếu chưa hợp lệ. `label` (vd "Bảng giá chung",
 * "Sân 2") để báo lỗi chỉ đúng bảng. Giờ kết thúc 00:00 nghĩa là hết ngày (24:00).
 */
export function fromDraft(
  draft: PriceTableDraft,
  label: string,
): { table: PriceTable } | { error: string } {
  const names = draft.columns.map((name) => name.trim());
  if (names.some((name) => !name)) return { error: `${label}: tên cột giá không được trống.` };
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
    return { error: `${label}: tên cột giá bị trùng.` };
  }
  if (draft.rows.length === 0) return { error: `${label}: thêm ít nhất một khung giờ.` };

  const rows: PriceTable["rows"] = [];
  for (const [index, row] of draft.rows.entries()) {
    const where = `${label}, khung giờ ${index + 1}`;
    const start = toMinutes(row.start);
    const end = row.end === "00:00" ? 1440 : toMinutes(row.end);
    if (start === null || end === null) return { error: `${where}: nhập giờ bắt đầu và kết thúc.` };
    if (start >= end) return { error: `${where}: giờ kết thúc phải sau giờ bắt đầu.` };
    if (row.weekdays.length === 0) return { error: `${where}: chọn ít nhất một thứ.` };
    const prices = row.prices.map(toAmount);
    if (prices.some((price) => price !== null && (Number.isNaN(price) || price < 0))) {
      return { error: `${where}: giá chỉ nhập chữ số, ví dụ 350000.` };
    }
    if (prices[0] === null || prices[0] === undefined) {
      return { error: `${where}: nhập giá ở cột "${names[0]}".` };
    }
    rows.push({
      weekdays: [...row.weekdays].sort((a, b) => a - b),
      startMinute: start,
      endMinute: end,
      prices,
    });
  }
  // Hai khung giờ không được chồng nhau ở cùng một thứ
  for (let day = 1; day <= 7; day++) {
    const spans = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => row.weekdays.includes(day))
      .sort((a, b) => a.row.startMinute - b.row.startMinute);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i].row.startMinute < spans[i - 1].row.endMinute) {
        return {
          error: `${label}: khung giờ ${spans[i].index + 1} chồng lên khung giờ ${spans[i - 1].index + 1} vào ${WEEKDAY_LABELS[day - 1]}.`,
        };
      }
    }
  }
  return { table: { columns: names, rows } };
}
