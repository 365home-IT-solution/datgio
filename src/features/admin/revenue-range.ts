/** Các kỳ thống kê của trang tổng quan (khớp `REVENUE_RANGES` của backend) */
export const REVENUE_RANGES = [
  { key: "today", label: "Hôm nay", caption: "hôm nay" },
  { key: "yesterday", label: "Hôm qua", caption: "hôm qua" },
  { key: "7d", label: "7 ngày", caption: "7 ngày gần nhất" },
  { key: "30d", label: "30 ngày", caption: "30 ngày gần nhất" },
  { key: "this_month", label: "Tháng này", caption: "tháng này" },
  { key: "last_month", label: "Tháng trước", caption: "tháng trước" },
  { key: "year", label: "Năm", caption: "năm nay" },
] as const;

export type RevenueRangeKey = (typeof REVENUE_RANGES)[number]["key"];

export const DEFAULT_RANGE: RevenueRangeKey = "30d";

export function parseRange(value: string | undefined): RevenueRangeKey {
  return REVENUE_RANGES.find((range) => range.key === value)?.key ?? DEFAULT_RANGE;
}

export const rangeCaption = (key: RevenueRangeKey) =>
  REVENUE_RANGES.find((range) => range.key === key)?.caption ?? "";

/** Nhãn ngắn của một cột biểu đồ: `14h`, `05/11`, `T11` */
export function bucketLabel(date: string, bucket: "hour" | "day" | "month"): string {
  if (bucket === "hour") return `${date.slice(11, 13)}h`;
  if (bucket === "month") return `T${Number(date.slice(5, 7))}`;
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
