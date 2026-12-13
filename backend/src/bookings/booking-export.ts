import { toXlsx, toXlsxSheets } from "../common/excel.js";

/** Xuất danh sách đơn đặt sân ra CSV mở được bằng Excel (UTF-8 có BOM để giữ tiếng Việt) */

const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Hoàn thành",
  cancelled: "Đã huỷ",
  no_show: "Vắng mặt",
};

const SOURCE_LABEL: Record<string, string> = { web: "Website", admin: "Tại quầy", app: "Ứng dụng" };

/** Dấu BOM UTF-8 để Excel nhận đúng tiếng Việt */
const BOM = String.fromCharCode(0xfeff);

export const EXPORT_HEADERS = [
  "Mã đơn",
  "Trạng thái",
  "Nguồn",
  "Sân thể thao",
  "Ngày chơi đầu tiên",
  "Các khung giờ",
  "Số khung giờ",
  "Khách hàng",
  "Số điện thoại",
  "Email",
  "Tổng tiền",
  "Tiền cọc",
  "Đã thu",
  "Còn lại",
  "Ghi chú của khách",
  "Ghi chú nội bộ",
  "Ngày tạo",
];

type ExportBooking = {
  code: string;
  status: string;
  source: string;
  courtName: string;
  slots: { date: string; unitName: string; startMinute: number; endMinute: number }[];
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  totalAmount: number;
  depositAmount: number;
  paidAmount: number;
  note: string | null;
  adminNote: string | null;
  createdAt: string | null;
};

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** "2026-11-26" → "26/11/2026" */
const dayText = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** Giờ Việt Nam của một thời điểm ISO, dạng "26/11/2026 14:30" */
function vnDateTime(iso: string | null) {
  if (!iso) return "";
  const local = new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString();
  return `${dayText(local.slice(0, 10))} ${local.slice(11, 16)}`;
}

/**
 * Một ô CSV: bọc nháy kép khi có dấu phẩy, nháy hoặc xuống dòng. Ô bắt đầu bằng `= + - @` (hoặc tab, xuống dòng) bị
 * Excel hiểu là công thức nên được chèn nháy đơn đứng đầu (chống chèn công thức từ tên khách, ghi chú).
 */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Các dòng dữ liệu của danh sách đơn (cùng cột với `EXPORT_HEADERS`), dùng chung cho CSV và Excel */
export function bookingsToRows(bookings: ExportBooking[]): (string | number | null)[][] {
  return bookings.map((booking) => {
    const dates = booking.slots.map((slot) => slot.date).sort();
    const slotText = booking.slots
      .map(
        (slot) =>
          `${dayText(slot.date)} ${clock(slot.startMinute)}-${clock(slot.endMinute)} ${slot.unitName}`,
      )
      .join("; ");
    return [
      booking.code,
      STATUS_LABEL[booking.status] ?? booking.status,
      SOURCE_LABEL[booking.source] ?? booking.source,
      booking.courtName,
      dates[0] ? dayText(dates[0]) : "",
      slotText,
      booking.slots.length,
      booking.buyerName,
      booking.buyerPhone,
      booking.buyerEmail,
      booking.totalAmount,
      booking.depositAmount,
      booking.paidAmount,
      Math.max(0, booking.totalAmount - booking.paidAmount),
      booking.note,
      booking.adminNote,
      vnDateTime(booking.createdAt),
    ];
  });
}

export function bookingsToCsv(bookings: ExportBooking[]): string {
  const lines = [
    EXPORT_HEADERS.map(csvCell).join(","),
    ...bookingsToRows(bookings).map((row) => row.map(csvCell).join(",")),
  ];
  // BOM để Excel nhận UTF-8; CRLF là chuẩn của CSV
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

/** Danh sách đơn ra tệp Excel (.xlsx) */
export function bookingsToXlsx(bookings: ExportBooking[]): Promise<Buffer> {
  const money = new Set([10, 11, 12, 13]);
  return toXlsx(
    "Đơn đặt sân",
    EXPORT_HEADERS.map((header, index) => ({
      header,
      width: index === 5 ? 48 : index === 14 || index === 15 ? 28 : 16,
      ...(money.has(index) && { numFmt: "#,##0" }),
    })),
    bookingsToRows(bookings),
  );
}

/** Đơn cho bảng kê kế toán (13 cột như `OrdersExport` của 365sport) */
export type AccountingBooking = {
  courtName: string;
  createdAt: string | null;
  buyerName: string;
  adminNote: string | null;
  slots: {
    date: string;
    unitName: string;
    startMinute: number;
    endMinute: number;
    price: number;
  }[];
  extras: { label: string; quantity: number; unitPrice: number; amount: number }[];
  /** Số tiền khách thực trả sau mọi khoản giảm (tổng tiền của đơn) */
  totalAmount: number;
  invoiceIssued: boolean;
};

export const ACCOUNTING_HEADERS = [
  "STT",
  "Ngày tháng",
  "Tên đơn vị",
  "Tên khách đặt / Chuyển khoản",
  "Thông tin người dùng",
  "Loại sân khách đặt",
  "SL",
  "ĐVT",
  "Dịch vụ đi kèm (SL x Đơn giá)",
  "Đơn giá sân",
  "Thành tiền (Sân + Dịch vụ)",
  "Khách thực trả (Sau giảm giá)",
  "Tình trạng xuất hóa đơn",
];

const dong = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)}₫`;

/**
 * Bảng kê kế toán: mỗi sân (chi nhánh) một trang, mỗi đơn một dòng; các khung giờ của đơn gộp trong ô, mỗi khung một
 * dòng. Số lượng là số phút của khung giờ.
 */
export function accountingToXlsx(bookings: AccountingBooking[]): Promise<Buffer> {
  const byCourt = new Map<string, AccountingBooking[]>();
  for (const booking of bookings) {
    byCourt.set(booking.courtName, [...(byCourt.get(booking.courtName) ?? []), booking]);
  }
  const sheets = [...byCourt.entries()].map(([name, items]) => ({
    name,
    columns: ACCOUNTING_HEADERS.map((header, index) => ({
      header,
      width: [6, 12, 22, 26, 26, 40, 8, 8, 36, 16, 18, 20, 18][index],
      ...([10, 11].includes(index) && { numFmt: "#,##0" }),
    })),
    wrapColumns: [4, 5, 6, 7, 8, 9],
    rows: items.map((item, index) => {
      const roomSubtotal = item.slots.reduce((sum, slot) => sum + slot.price, 0);
      const servicesTotal = item.extras.reduce((sum, extra) => sum + extra.amount, 0);
      return [
        index + 1,
        item.createdAt ? vnDateTime(item.createdAt).slice(0, 10) : "",
        item.courtName,
        item.buyerName,
        item.adminNote,
        item.slots
          .map(
            (slot) =>
              `${slot.unitName} - ${dayText(slot.date)} ${clock(slot.startMinute)}-${clock(slot.endMinute)}`,
          )
          .join("\n"),
        item.slots.map((slot) => slot.endMinute - slot.startMinute).join("\n"),
        item.slots.map(() => "Phút").join("\n"),
        item.extras
          .map((extra) => `• ${extra.label} (x${extra.quantity}) - ${dong(extra.unitPrice)}`)
          .join("\n"),
        item.slots.map((slot) => dong(slot.price)).join("\n"),
        roomSubtotal + servicesTotal,
        item.totalAmount,
        item.invoiceIssued ? "Đã xuất" : "Chưa xuất",
      ];
    }),
  }));
  return toXlsxSheets(
    sheets.length > 0
      ? sheets
      : [{ name: "Tất cả", columns: ACCOUNTING_HEADERS.map((header) => ({ header })), rows: [] }],
  );
}
