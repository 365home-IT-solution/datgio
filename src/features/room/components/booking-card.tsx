"use client";

import { Button } from "@/components/ui/button";
import { ChosenSlots, PriceBreakdown } from "@/features/room/components/booking-summary";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { scrollToCalendar, useRoomBooking } from "@/features/room/components/room-booking-context";
import { formatVnd } from "@/features/search/listing";
import { cn } from "@/lib/utils";

const LABEL = "text-[10px] font-bold tracking-wide uppercase";

/** Giá đầu thẻ đặt phòng: chưa chọn thì "Từ … / khung giờ", đã chọn thì tổng tạm tính. */
function PriceHeading() {
  const { room, chosen, quote } = useRoomBooking();
  if (chosen.length === 0) {
    return (
      <p>
        <span className="text-muted-foreground">Từ </span>
        <span className="text-2xl font-semibold">{formatVnd(room.slotPrice)}</span>
        <span className="text-muted-foreground"> / khung giờ</span>
      </p>
    );
  }
  return (
    <p>
      <span className="text-2xl font-semibold underline underline-offset-2">
        {formatVnd(quote.total)}
      </span>
      <span className="text-muted-foreground"> cho {chosen.length} khung giờ</span>
    </p>
  );
}

/** Thẻ đặt phòng bên phải (máy tính), dính khi cuộn. */
export function BookingCard() {
  const { room, chosen, guests, setGuests, startCheckout } = useRoomBooking();

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-[0_6px_20px_rgb(0_0_0/0.12)]">
      <PriceHeading />

      <div className="mt-6 rounded-xl border">
        <div className="border-b p-3">
          <p className={LABEL}>Thời gian đã chọn</p>
          {chosen.length > 0 ? (
            <ChosenSlots className="mt-1" />
          ) : (
            <Button
              type="button"
              variant="link"
              onClick={scrollToCalendar}
              className="h-auto p-0 text-sm font-normal text-muted-foreground underline"
            >
              Chọn khung giờ ở lịch đặt phòng
            </Button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 p-3">
          <div>
            <p className={LABEL}>Khách</p>
            <p className="text-sm">
              {guests} khách · tối đa {room.maxGuests}
            </p>
          </div>
          <QuantityStepper
            label="khách"
            value={guests}
            min={1}
            max={room.maxGuests}
            onChange={setGuests}
          />
        </div>
      </div>

      <Button
        type="button"
        onClick={startCheckout}
        className="mt-4 h-12 w-full rounded-xl text-base font-semibold"
      >
        {chosen.length > 0 ? "Đặt phòng" : "Chọn khung giờ"}
      </Button>
      <p className="mt-3 text-center text-sm text-muted-foreground">Bạn vẫn chưa bị trừ tiền</p>

      {chosen.length > 0 && <PriceBreakdown className="mt-6" />}
    </div>
  );
}

/** Thanh đặt phòng dưới đáy (điện thoại / máy tính bảng), dính khi cuộn trong trang phòng. */
export function MobileBookingBar() {
  const { room, chosen, quote, startCheckout } = useRoomBooking();
  return (
    <div className="sticky bottom-0 z-30 -mx-4 flex items-center justify-between gap-4 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:hidden">
      <div className="min-w-0">
        <p
          className={cn(
            "truncate font-semibold",
            chosen.length > 0 && "underline underline-offset-2",
          )}
        >
          {formatVnd(chosen.length > 0 ? quote.total : room.slotPrice)}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {chosen.length > 0
            ? `Cho ${chosen.length} khung giờ · đã gồm giảm giá`
            : "Mỗi khung giờ · giảm thêm từ 2 khung"}
        </p>
      </div>
      <Button
        type="button"
        onClick={startCheckout}
        className="h-12 shrink-0 rounded-xl px-6 text-base font-semibold"
      >
        {chosen.length > 0 ? "Đặt phòng" : "Chọn khung giờ"}
      </Button>
    </div>
  );
}
