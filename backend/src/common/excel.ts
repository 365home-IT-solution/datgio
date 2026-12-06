import ExcelJS from "exceljs";

export type ExcelColumn = {
  header: string;
  width?: number;
  /** Định dạng số của ô, vd `#,##0` cho tiền */
  numFmt?: string;
};

/** Ô bắt đầu bằng `= + - @` bị Excel hiểu là công thức: chèn nháy đơn đứng đầu (chống chèn công thức từ dữ liệu khách nhập) */
const safe = (value: string | number | boolean | Date | null | undefined) =>
  typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : (value ?? "");

/**
 * Dựng tệp Excel (.xlsx) một trang: hàng tiêu đề đậm cố định, tự lọc, cột có độ rộng và định dạng số. Trả `Buffer` để
 * backend gửi base64 trong JSON (web tải về qua route riêng vì trình duyệt không cầm token backend).
 */
export async function toXlsx(
  sheetName: string,
  columns: ExcelColumn[],
  rows: (string | number | boolean | Date | null | undefined)[][],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = columns.map((column) => ({
    header: column.header,
    width: column.width ?? 16,
    style: column.numFmt ? { numFmt: column.numFmt } : {},
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: "middle" };
  for (const row of rows) sheet.addRow(row.map(safe));
  if (columns.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length },
    };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
