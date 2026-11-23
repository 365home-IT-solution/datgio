"use client";

import { SlotGrid } from "@/features/booking/components/slot-grid";
import { addDays, type BookableRoom } from "@/features/booking/room-availability";
import { useRoomBooking } from "@/features/room/components/room-booking-context";
import { multiSlotDiscountPercent } from "@/features/room/room-detail";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

/** Số ngày hiện trong bảng khung giờ */
const DAYS_AHEAD = 14;

/** Mức giảm khi đặt nhiều khung, hiện dưới bảng */
const DISCOUNT_STEPS = [2, 3, 4].map((count) => ({
  count,
  percent: multiSlotDiscountPercent(count),
}));

/**
 * Lịch đặt phòng của một phòng: dòng là ngày, cột là khung giờ. Chọn được nhiều khung (giảm thêm
 * khi chọn 2 khung trở lên); bấm lại khung đang chọn để bỏ.
 */
export function RoomSlotCalendar() {
  const { room, selected, toggleSlot } = useRoomBooking();
  const now = useNow();
  const today = now && new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = today ? Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index)) : [];
  // Bảng dùng chung với lịch trang chủ, cần dạng phòng của bảng lịch
  const bookable: BookableRoom = {
    id: room.slug,
    name: room.name,
    flashSale: false,
    slots: room.slots,
  };

  return (
    <div>
      {!now ? (
        <div className="h-96 animate-pulse rounded-3xl bg-muted" />
      ) : (
        <SlotGrid
          rooms={[bookable]}
          days={days}
          now={now}
          selected={selected}
          onSelect={toggleSlot}
          showRoomNames={false}
        />
      )}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <Legend className="border border-primary/30 bg-card">Còn trống</Legend>
        <Legend className="bg-muted">Đã có khách</Legend>
        <Legend className="bg-primary">Đang chọn</Legend>
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        Giảm thêm{" "}
        {DISCOUNT_STEPS.map(({ count, percent }, index) => (
          <span key={count}>
            {index > 0 && ", "}
            <strong className="font-medium text-foreground">{percent}%</strong> khi chọn {count}{" "}
            khung giờ
          </span>
        ))}
        .
      </p>
    </div>
  );
}

function Legend({ className, children }: { className: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={cn("h-3 w-6 rounded-full", className)} />
      {children}
    </li>
  );
}
