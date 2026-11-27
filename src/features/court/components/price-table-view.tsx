import { formatMinute } from "@/features/admin/court-booking";
import { WEEKDAY_LABELS } from "@/features/admin/price-table";
import type { PublicPriceTable } from "@/services/backend/catalog";

const money = (value: number | null) =>
  value === null ? "-" : new Intl.NumberFormat("vi-VN").format(value);

/** "T2 - T6", "T7, CN", "Cả tuần": gom các thứ liền nhau cho gọn */
function weekdayText(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return "Cả tuần";
  const runs: number[][] = [];
  for (const day of sorted) {
    const last = runs.at(-1);
    if (last && day === last[last.length - 1] + 1) last.push(day);
    else runs.push([day]);
  }
  return runs
    .map((run) =>
      run.length >= 3
        ? `${WEEKDAY_LABELS[run[0] - 1]} - ${WEEKDAY_LABELS[run[run.length - 1] - 1]}`
        : run.map((day) => WEEKDAY_LABELS[day - 1]).join(", "),
    )
    .join(", ");
}

/** Bảng giá chỉ đọc: mỗi hàng là một khung giờ theo thứ, mỗi cột là một mức giá (đồng) */
export function PriceTableView({ table }: { table: PublicPriceTable }) {
  return (
    <div className="overflow-x-auto rounded-2xl border">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Thứ
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Khung giờ
            </th>
            {table.columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 text-right font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {table.rows.map((row, index) => (
            <tr key={index}>
              <td className="px-4 py-3">{weekdayText(row.weekdays)}</td>
              <td className="px-4 py-3 tabular-nums">
                {formatMinute(row.startMinute)} - {formatMinute(row.endMinute)}
                {row.label && <span className="ml-2 text-muted-foreground">{row.label}</span>}
              </td>
              {row.prices.map((price, at) => (
                <td key={at} className="px-4 py-3 text-right font-medium tabular-nums">
                  {money(price)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
