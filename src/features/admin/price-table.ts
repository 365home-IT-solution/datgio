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
  /** Nhãn khung giờ (vd "Ca sáng"), để trống nếu không đặt */
  label: string;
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
  label: "",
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
      label: row.label ?? "",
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
    if (row.label.trim().length > 100) return { error: `${where}: nhãn tối đa 100 ký tự.` };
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
      label: row.label.trim() || null,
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

/** Các thứ → chữ ngắn: [1..7] = "T2 - CN", [1,2,3,4,7] = "T2 - T5, CN" (các thứ liền nhau gộp thành khoảng) */
export function formatWeekdays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    const from = WEEKDAY_LABELS[sorted[i] - 1];
    const to = WEEKDAY_LABELS[sorted[j] - 1];
    parts.push(j - i >= 1 ? `${from} - ${to}` : from);
    i = j + 1;
  }
  return parts.join(", ");
}

/** Phút từ 0 giờ → "6h", "6h30", "24h" (1440 = hết ngày) */
export function formatHour(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export type PreviewGroup = { days: string; rows: PriceTable["rows"] };

/** Gom các hàng cùng tập thứ thành một nhóm (cột Thứ gộp ô), hàng trong nhóm xếp theo giờ bắt đầu */
export function groupByWeekdays(rows: PriceTable["rows"]): PreviewGroup[] {
  const groups = new Map<string, PreviewGroup>();
  for (const row of rows) {
    const days = formatWeekdays(row.weekdays);
    const group = groups.get(days) ?? { days, rows: [] };
    group.rows.push(row);
    groups.set(days, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    rows: [...group.rows].sort((a, b) => a.startMinute - b.startMinute),
  }));
}
