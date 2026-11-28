import { formatMinute } from "@/features/admin/court-booking";
import type { PublicSlot } from "@/services/backend/catalog";

const money = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

/** Khung giờ và giá của một sân chơi, chỉ đọc: mỗi hàng là một khung giờ cố định kèm giá cả khung (đồng) */
export function SlotPriceList({ slots }: { slots: PublicSlot[] }) {
  const sorted = [...slots].sort(
    (a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute,
  );
  return (
    <div className="overflow-x-auto rounded-2xl border">
      <table className="w-full min-w-[320px] text-left text-sm">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Khung giờ
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Giá
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((slot) => (
            <tr key={slot.id}>
              <td className="px-4 py-3 tabular-nums">
                {formatMinute(slot.startMinute)} - {formatMinute(slot.endMinute)}
                {slot.endMinute > 1440 ? " (qua đêm)" : ""}
                {slot.label && <span className="ml-2 text-muted-foreground">{slot.label}</span>}
              </td>
              <td className="px-4 py-3 text-right font-medium tabular-nums">{money(slot.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
