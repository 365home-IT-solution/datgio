/** Các kỳ thống kê của trang tổng quan (khớp `REVENUE_RANGES` của backend) */
export const REVENUE_RANGES = [
  { key: "today", label: "Hôm nay", caption: "hôm nay" },
  { key: "yesterday", label: "Hôm qua", caption: "hôm qua" },
  { key: "7d", label: "7 ngày", caption: "7 ngày gần nhất" },
  { key: "30d", label: "30 ngày", caption: "30 ngày gần nhất" },
  { key: "90d", label: "90 ngày", caption: "90 ngày gần nhất" },
  { key: "this_month", label: "Tháng này", caption: "tháng này" },
  { key: "last_month", label: "Tháng trước", caption: "tháng trước" },
  { key: "year", label: "Năm nay", caption: "năm nay" },
  { key: "last_year", label: "Năm trước", caption: "năm trước" },
  { key: "custom", label: "Tùy chọn", caption: "khoảng ngày tùy chọn" },
] as const;

export type RevenueRangeKey = (typeof REVENUE_RANGES)[number]["key"];

export const DEFAULT_RANGE: RevenueRangeKey = "30d";

/** Kỳ đang xem: một kỳ có sẵn, hoặc `custom` kèm ngày bắt đầu và kết thúc (YYYY-MM-DD, gồm cả hai đầu) */
export type RangeSpec = { key: RevenueRangeKey; from?: string; to?: string };

/** Số ngày tối đa của khoảng tùy chọn (khớp backend) */
export const MAX_CUSTOM_DAYS = 366;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Số ngày của khoảng `from`..`to` gồm cả hai đầu; NaN khi ngày không hợp lệ */
export function customDays(from: string, to: string): number {
  if (!DATE.test(from) || !DATE.test(to)) return Number.NaN;
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
}

/** Đọc kỳ từ đường dẫn (`?range=&from=&to=`); khoảng tùy chọn sai thì quay về kỳ mặc định */
export function parseRange(params: { range?: string; from?: string; to?: string }): RangeSpec {
  const key = REVENUE_RANGES.find((range) => range.key === params.range)?.key ?? DEFAULT_RANGE;
  if (key !== "custom") return { key };
  const days = customDays(params.from ?? "", params.to ?? "");
  return days >= 1 && days <= MAX_CUSTOM_DAYS
    ? { key, from: params.from, to: params.to }
    : { key: DEFAULT_RANGE };
}

const dayMonthYear = (date: string) =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

export const rangeCaption = (spec: RangeSpec) =>
  spec.key === "custom" && spec.from && spec.to
    ? `${dayMonthYear(spec.from)} - ${dayMonthYear(spec.to)}`
    : (REVENUE_RANGES.find((range) => range.key === spec.key)?.caption ?? "");

/** Phần query của đường dẫn và API: `range=custom&from=...&to=...` */
export const rangeQueryString = (spec: RangeSpec) =>
  `range=${spec.key}${spec.key === "custom" && spec.from && spec.to ? `&from=${spec.from}&to=${spec.to}` : ""}`;

/** Nhãn ngắn của một cột biểu đồ: `14h`, `05/11`, `T11` */
export function bucketLabel(date: string, bucket: "hour" | "day" | "month"): string {
  if (bucket === "hour") return `${date.slice(11, 13)}h`;
  if (bucket === "month") return `T${Number(date.slice(5, 7))}`;
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
