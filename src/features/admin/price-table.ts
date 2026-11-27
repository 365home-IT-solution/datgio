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
  patch: Partial<Pick<PriceRowDraft, "weekdays" | "start" | "end" | "label" | "prices">> = {},
): PriceRowDraft => ({
  key: newKey(),
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  start: "06:00",
  end: "22:00",
  label: "",
  prices: Array.from({ length: columns }, () => ""),
  ...patch,
});

/** Giới hạn của "đặt giá ngẫu nhiên" (như `RoomSlotRandomizer` của 365sport): số khung giờ, giờ mở và đóng cửa */
export const RANDOM_SLOT_MIN = 1;
export const RANDOM_SLOT_MAX = 17;
export const RANDOM_SLOT_DEFAULT = 8;
const RANDOM_OPEN_HOUR = 5;
const RANDOM_CLOSE_HOUR = 22;

/** Số nguyên ngẫu nhiên trong [min, max] */
const randomInt = (min: number, max: number, rng: () => number) =>
  min + Math.floor(rng() * (max - min + 1));

const hourClock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/**
 * Sinh sẵn một bộ khung giờ và giá gợi ý để người dùng xem rồi mới lưu, đúng thuật toán của 365sport: `count` khung 1
 * giờ liền nhau (1 đến 17, mặc định 8) trong 05:00 đến 22:00, giờ bắt đầu đầu tiên ngẫu nhiên từ 5 đến (22 trừ
 * `count`), áp dụng cả tuần. Khung bắt đầu từ 17 đến dưới 21 giờ là cao điểm: giá 200.000 đến 300.000; còn lại 100.000
 * đến 180.000; đều làm tròn xuống 10.000. Giá ghi vào cột gốc, các cột thêm để trống. Nhãn là "HH:MM - HH:MM".
 */
export function randomRows(
  count: number,
  columns: number,
  rng: () => number = Math.random,
): PriceRowDraft[] {
  const wanted = Number.isFinite(count) ? Math.trunc(count) : RANDOM_SLOT_DEFAULT;
  const total = Math.min(RANDOM_SLOT_MAX, Math.max(RANDOM_SLOT_MIN, wanted));
  const first = randomInt(RANDOM_OPEN_HOUR, RANDOM_CLOSE_HOUR - total, rng);
  return Array.from({ length: total }, (_, index) => {
    const hour = first + index;
    const peak = hour >= 17 && hour < 21;
    const price = peak ? randomInt(200_000, 300_000, rng) : randomInt(100_000, 180_000, rng);
    const rounded = Math.floor(price / 10_000) * 10_000;
    return emptyRow(columns, {
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      start: hourClock(hour),
      end: hourClock(hour + 1),
      label: `${hourClock(hour)} - ${hourClock(hour + 1)}`,
      prices: Array.from({ length: columns }, (_, i) => (i === 0 ? String(rounded) : "")),
    });
  });
}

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
  // 1440 → "00:00" (hết ngày); quá 1440 là qua đêm: giờ kết thúc nằm ở ngày hôm sau
  const m = minute >= 1440 ? minute - 1440 : minute;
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
 * "Sân 2") để báo lỗi chỉ đúng bảng. Giờ kết thúc 00:00 nghĩa là hết ngày (24:00); giờ kết thúc nhỏ hơn giờ bắt đầu
 * (vd 22:00 - 02:00) là khung giờ qua đêm, kết thúc ở ngày hôm sau.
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
    let end = row.end === "00:00" ? 1440 : toMinutes(row.end);
    if (start === null || end === null) return { error: `${where}: nhập giờ bắt đầu và kết thúc.` };
    if (start === end) return { error: `${where}: giờ kết thúc phải khác giờ bắt đầu.` };
    if (end < start) end += 1440;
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
  // Hai khung giờ không được chồng nhau ở cùng một thứ; khung giờ qua đêm còn chiếm đầu ngày hôm sau
  for (let day = 1; day <= 7; day++) {
    const previous = day === 1 ? 7 : day - 1;
    const spans: { start: number; end: number; index: number; carried: boolean }[] = [];
    rows.forEach((row, index) => {
      if (row.weekdays.includes(day)) {
        spans.push({
          start: row.startMinute,
          end: Math.min(row.endMinute, 1440),
          index,
          carried: false,
        });
      }
      if (row.weekdays.includes(previous) && row.endMinute > 1440) {
        spans.push({ start: 0, end: row.endMinute - 1440, index, carried: true });
      }
    });
    spans.sort((a, b) => a.start - b.start);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i].start < spans[i - 1].end) {
        return {
          error: `${label}: khung giờ ${spans[i].index + 1} chồng lên khung giờ ${spans[i - 1].index + 1} vào ${WEEKDAY_LABELS[day - 1]}${spans[i].carried || spans[i - 1].carried ? " (khung giờ qua đêm kéo sang ngày này)" : ""}.`,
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
  const h = Math.floor(minute / 60) % (minute > 1440 ? 24 : 25);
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
