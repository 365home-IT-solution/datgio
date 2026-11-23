"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { SlotSelection } from "@/features/booking/components/slot-grid";
import type { RoomSlot } from "@/features/booking/room-availability";
import { quoteBooking, type BookingQuote, type RoomDetail } from "@/features/room/room-detail";

/** Một khung đã chọn kèm ngày, đã sắp theo thời gian */
export type ChosenSlot = { date: string; slot: RoomSlot };

type RoomBooking = {
  room: RoomDetail;
  selected: SlotSelection[];
  chosen: ChosenSlot[];
  toggleSlot: (selection: SlotSelection) => void;
  removeSlot: (date: string, slotId: string) => void;
  clearSlots: () => void;
  serviceCounts: Record<string, number>;
  setServiceCount: (id: string, count: number) => void;
  guests: number;
  setGuests: (guests: number) => void;
  quote: BookingQuote;
  /** Cửa sổ form đặt phòng (mở từ thẻ đặt phòng hoặc thanh dưới đáy điện thoại) */
  checkoutOpen: boolean;
  setCheckoutOpen: (open: boolean) => void;
  /** Đã chọn khung giờ thì mở form, chưa thì cuộn tới lịch */
  startCheckout: () => void;
};

const RoomBookingContext = createContext<RoomBooking | null>(null);

/** id phần tử lịch đặt phòng, để nút "Chọn khung giờ" cuộn tới */
export const SLOT_CALENDAR_ID = "lich-dat-phong";

export function scrollToCalendar() {
  document.getElementById(SLOT_CALENDAR_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const sameSlot = (a: SlotSelection, b: SlotSelection) =>
  a.roomId === b.roomId && a.date === b.date && a.slotId === b.slotId;

/**
 * Trạng thái đặt phòng dùng chung cho lịch, dịch vụ thêm, thẻ đặt phòng và form: các phần nằm ở
 * nhiều chỗ trên trang nên giữ trạng thái ở đây thay vì truyền qua props.
 */
export function RoomBookingProvider({
  room,
  children,
}: {
  room: RoomDetail;
  children: React.ReactNode;
}) {
  const [selected, setSelected] = useState<SlotSelection[]>([]);
  const [serviceCounts, setServiceCounts] = useState<Record<string, number>>({});
  const [guests, setGuests] = useState(Math.min(2, room.maxGuests));
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const value = useMemo<RoomBooking>(() => {
    const chosen = selected
      .flatMap(({ date, slotId }) => {
        const slot = room.slots.find((item) => item.id === slotId);
        return slot ? [{ date, slot }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.slot.start.localeCompare(b.slot.start));

    return {
      room,
      selected,
      chosen,
      toggleSlot: (selection) =>
        setSelected((prev) =>
          prev.some((item) => sameSlot(item, selection))
            ? prev.filter((item) => !sameSlot(item, selection))
            : [...prev, selection],
        ),
      removeSlot: (date, slotId) =>
        setSelected((prev) => prev.filter((item) => item.date !== date || item.slotId !== slotId)),
      clearSlots: () => setSelected([]),
      serviceCounts,
      setServiceCount: (id, count) =>
        setServiceCounts((prev) => ({ ...prev, [id]: Math.max(0, count) })),
      guests,
      setGuests: (next) => setGuests(Math.min(room.maxGuests, Math.max(1, next))),
      quote: quoteBooking(
        room,
        chosen.map((item) => item.slot),
        serviceCounts,
      ),
      checkoutOpen,
      setCheckoutOpen,
      startCheckout: () => (chosen.length > 0 ? setCheckoutOpen(true) : scrollToCalendar()),
    };
  }, [room, selected, serviceCounts, guests, checkoutOpen]);

  return <RoomBookingContext value={value}>{children}</RoomBookingContext>;
}

export function useRoomBooking(): RoomBooking {
  const context = useContext(RoomBookingContext);
  if (!context) throw new Error("useRoomBooking phải nằm trong RoomBookingProvider");
  return context;
}
