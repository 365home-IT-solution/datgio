import { fromDraft, formatHour, groupByWeekdays, type PriceTableDraft } from "../price-table";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const CELL = "border px-3 py-3 text-center";

/**
 * Bảng giá niêm yết dựng từ dữ liệu đang nhập, để người nhập hình dung khách sẽ thấy gì: tên bảng ở trên, cột Thứ gộp ô
 * cho các khung giờ cùng thứ, cột "Cố định" rồi các cột thêm. Chưa nhập đủ hợp lệ thì chỉ nhắc, không hiện bảng sai.
 */
export function PriceTablePreview({ title, value }: { title: string; value: PriceTableDraft }) {
  const parsed = fromDraft(value, title);
  if ("error" in parsed) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Bản xem trước sẽ hiện khi bảng giá nhập đủ và hợp lệ. {parsed.error}
      </p>
    );
  }
  const { columns } = parsed.table;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Xem trước</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse border text-sm text-primary">
          <caption className="border border-b-0 px-3 py-3 text-base font-semibold text-primary">
            {title}
          </caption>
          <thead>
            <tr className="font-semibold">
              <th className={CELL}>Thứ</th>
              <th className={CELL}>Khung giờ</th>
              {columns.map((name) => (
                <th key={name} className={CELL}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupByWeekdays(parsed.table.rows).map((group) =>
              group.rows.map((row, index) => (
                <tr key={`${group.days}-${row.startMinute}`}>
                  {index === 0 && (
                    <td rowSpan={group.rows.length} className={`${CELL} font-medium`}>
                      {group.days}
                    </td>
                  )}
                  <td className={CELL}>
                    {formatHour(row.startMinute)} - {formatHour(row.endMinute)}
                    {row.label && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {row.label}
                      </span>
                    )}
                  </td>
                  {columns.map((name, column) => (
                    <td key={name} className={`${CELL} tabular-nums`}>
                      {row.prices[column] === null ? "-" : money(row.prices[column])}
                    </td>
                  ))}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
