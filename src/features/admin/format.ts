/** Đổi giá trị ô nhập ↔ dữ liệu API, định dạng tiền (dùng ở cả server và client) */

/** "" → null, giữ chữ đã cắt khoảng trắng */
export const toText = (value: string): string | null => value.trim() || null;

/** Số tiền / số nguyên: "350.000" hay "350 000" → 350000; "" → null; sai → NaN (form báo lỗi) */
export const toAmount = (value: string): number | null => {
  const clean = value.replace(/[.\s]/g, "");
  return clean === "" ? null : Number(clean);
};

/** Số thập phân (diện tích, toạ độ): "25,5" hay "25.5" → 25.5; "" → null; sai → NaN */
export const toDecimal = (value: string): number | null => {
  const clean = value.trim().replace(",", ".");
  return clean === "" ? null : Number(clean);
};

export const fromNumber = (value: number | null | undefined): string =>
  value === null || value === undefined ? "" : String(value);

/** 350000 → "350.000đ" */
export const formatMoney = (value: number | null): string =>
  value === null ? "Chưa có giá" : `${new Intl.NumberFormat("vi-VN").format(value)}đ`;

const VN = "Asia/Ho_Chi_Minh";

/** Giờ:phút theo giờ Việt Nam, vd `14:30` */
export const formatClock = (iso: string | null): string =>
  iso
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: VN,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso))
    : "—";

/** Mốc thời gian tương đối ngắn gọn: `vừa xong`, `4 phút trước`, `3 giờ trước`, `2 ngày trước` */
export function formatAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} giờ trước`;
  return `${Math.floor(minutes / 1440)} ngày trước`;
}

/** Ngày giờ theo giờ Việt Nam, vd `17/11/2026 23:50` */
export const formatDateTime = (iso: string | null): string =>
  iso
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: VN,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso))
    : "—";

/** ISO → giá trị ô `datetime-local` theo giờ Việt Nam, vd `2026-11-17T23:50` */
export const toLocalInput = (iso: string | null): string =>
  iso
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: VN,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .format(new Date(iso))
        .replace(" ", "T")
    : "";

/** Giá trị ô `datetime-local` (giờ Việt Nam) → ISO */
export const fromLocalInput = (local: string): string =>
  new Date(`${local}:00+07:00`).toISOString();

/** Giá gọn cho ô lịch: 128000 → "128k", 1250000 → "1,25tr" */
export const compactPrice = (value: number | null): string => {
  if (value === null) return "";
  if (value >= 1_000_000)
    return `${(value / 1_000_000)
      .toFixed(2)
      .replace(/\.?0+$/, "")
      .replace(".", ",")}tr`;
  return `${Math.round(value / 1000)}k`;
};
