/** Số lượng kho: tối đa 2 số lẻ, dấu phẩy thập phân theo kiểu Việt Nam */
export const formatQty = (value: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value);

/** Đọc số người dùng gõ ("1,5" hoặc "1.5"); trả `null` nếu để trống, `NaN` nếu không phải số không âm */
export function parseQty(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (clean === "") return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 ? value : Number.NaN;
}

/** Đọc số tiền nguyên, bỏ dấu chấm ngăn nghìn */
export function parseMoney(text: string): number | null {
  const clean = text.trim().replace(/[.\s]/g, "");
  if (clean === "") return null;
  const value = Number(clean);
  return Number.isInteger(value) && value >= 0 ? value : Number.NaN;
}
