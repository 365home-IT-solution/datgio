"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRoomBooking } from "@/features/room/components/room-booking-context";
import { slotDateLabel, slotPrice, slotTimeLabel } from "@/features/room/room-detail";
import { formatVnd } from "@/features/search/listing";
import { cn } from "@/lib/utils";

/** Các khung giờ đã chọn, mỗi khung một dòng có nút bỏ chọn. */
export function ChosenSlots({ className }: { className?: string }) {
  const { room, chosen, removeSlot } = useRoomBooking();
  return (
    <ul className={cn("space-y-1", className)}>
      {chosen.map(({ date, slot }) => (
        <li key={`${date}-${slot.id}`} className="flex items-center justify-between gap-2 text-sm">
          <span>
            <span className="font-medium">{slotDateLabel(date)}</span> · {slotTimeLabel(slot)}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            {formatVnd(slotPrice(room, slot))}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Bỏ chọn ${slotDateLabel(date)}, ${slotTimeLabel(slot)}`}
              onClick={() => removeSlot(date, slot.id)}
              className="size-7 rounded-full"
            >
              <X aria-hidden />
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Chi tiết thanh toán: giá cơ bản, giảm khi đặt nhiều khung, dịch vụ thêm, tổng tạm tính. */
export function PriceBreakdown({ className }: { className?: string }) {
  const { chosen, quote } = useRoomBooking();
  return (
    <dl className={cn("space-y-3", className)}>
      <Row label={`Giá cơ bản (${chosen.length} khung giờ)`} value={formatVnd(quote.base)} />
      {quote.discount > 0 && (
        <Row
          label={`Giảm ${quote.discountPercent}% khi đặt ${chosen.length} khung giờ`}
          value={`−${formatVnd(quote.discount)}`}
          className="text-primary"
        />
      )}
      {quote.services > 0 && <Row label="Dịch vụ thêm" value={formatVnd(quote.services)} />}
      <Row
        label="Tổng tiền tạm tính"
        value={formatVnd(quote.total)}
        className="border-t pt-4 font-semibold"
      />
    </dl>
  );
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
