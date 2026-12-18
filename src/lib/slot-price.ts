/** Giá ngắn gọn trên ô khung giờ: 120000 → "120k", 125500 → "125,5k", 1200000 → "1,2tr" */
export function shortMoney(value: number): string {
  const trim = (number: number) => String(Math.round(number * 10) / 10).replace(".", ",");
  if (value >= 1_000_000) return `${trim(value / 1_000_000)}tr`;
  if (value >= 1_000) return `${trim(value / 1_000)}k`;
  return `${value}đ`;
}

/** Viền nhiều màu của ô khung giờ đang có khuyến mãi; chỉ dùng cho ô đang giảm giá, ô khác giữ viền thường */
export const DISCOUNT_BORDER =
  "border-2 border-transparent [background:linear-gradient(var(--color-background),var(--color-background))_padding-box,linear-gradient(120deg,var(--color-primary),var(--color-warning),var(--color-destructive))_border-box]";
