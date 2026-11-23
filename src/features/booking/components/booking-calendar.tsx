"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoomMonthCalendar } from "@/features/booking/components/room-month-calendar";
import { SlotGrid, type SlotSelection } from "@/features/booking/components/slot-grid";
import {
  addDays,
  dateKey,
  isOvernight,
  shortDate,
  weekdayLabel,
  type BookableRoom,
} from "@/features/booking/room-availability";
import { useSearchStore } from "@/features/search/search-store";
import { useIsWide } from "@/hooks/use-is-wide";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

/** Số ngày hiện trong bảng khung giờ */
const DAYS_AHEAD = 14;

const PAGE_BUTTON = "h-10 gap-1 rounded-full px-4 shadow-xs";

/**
 * Trượt ngang kiểu băng chuyền: trang cũ trượt ra và trang mới trượt vào cùng lúc (không mờ về 0,
 * nên không chớp nền trắng). Sang phải là phòng tiếp theo, sang trái là phòng trước.
 */
const SLIDE = {
  enter: (direction: number) => ({ x: `${direction * 100}%` }),
  center: { x: "0%" },
  exit: (direction: number) => ({ x: `${direction * -100}%` }),
};

/**
 * Bảng lịch đặt phòng theo hình thức đang chọn trên header:
 * - Theo giờ / qua đêm: bảng khung giờ × ngày, mỗi lần 2 phòng (qua đêm chỉ hiện khung qua đêm).
 * - Theo ngày: lịch tháng của từng phòng.
 */
export function BookingCalendar({
  rooms,
  note,
  className,
}: {
  rooms: BookableRoom[];
  /** Dòng chú thích nhỏ dưới tiêu đề */
  note?: string;
  className?: string;
}) {
  const headingId = useId();
  const mode = useSearchStore((state) => state.mode);
  const now = useNow();
  const [{ page, direction }, setPaging] = useState({ page: 0, direction: 1 });
  // Màn hình lớn 2 phòng mỗi trang, màn hình nhỏ 1 phòng để bảng vừa khung không phải cuộn ngang
  const roomsPerPage = useIsWide() ? 2 : 1;
  const [selected, setSelected] = useState<SlotSelection | null>(null);

  if (rooms.length === 0) return null;

  const isDay = mode === "day";
  const visibleRooms = rooms
    .map((room) =>
      mode === "overnight" ? { ...room, slots: room.slots.filter(isOvernight) } : room,
    )
    .filter((room) => room.slots.length > 0);
  const pageCount = Math.ceil(visibleRooms.length / roomsPerPage);
  const current = Math.min(page, pageCount - 1);
  const pageRooms = visibleRooms.slice(current * roomsPerPage, (current + 1) * roomsPerPage);
  const firstRoom = current * roomsPerPage + 1;
  const lastRoom = Math.min((current + 1) * roomsPerPage, visibleRooms.length);
  const today = now && new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = today ? Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index)) : [];

  const selectedRoom = rooms.find((room) => room.id === selected?.roomId);
  const selectedSlot = selectedRoom?.slots.find((slot) => slot.id === selected?.slotId);
  const selectedDay = selected && days.find((day) => selected.date === dateKey(day));

  /** Chuyển trang vòng tròn: qua phòng cuối thì về phòng đầu và ngược lại. */
  const goTo = (step: 1 | -1) =>
    setPaging({ page: (current + step + pageCount) % pageCount, direction: step });

  return (
    <section aria-labelledby={headingId} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id={headingId} className="text-xl font-semibold sm:text-2xl">
            Lịch đặt phòng
          </h2>
          {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
        </div>
        {!isDay && pageCount > 1 && (
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className={PAGE_BUTTON}
              onClick={() => goTo(-1)}
            >
              <ChevronLeft aria-hidden />
              Trước
            </Button>
            <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
              Phòng {firstRoom === lastRoom ? firstRoom : `${firstRoom}–${lastRoom}`} /{" "}
              {visibleRooms.length}
            </span>
            <Button type="button" variant="outline" className={PAGE_BUTTON} onClick={() => goTo(1)}>
              Sau
              <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 sm:mt-6">
        {!today ? (
          <div className="h-96 animate-pulse rounded-3xl bg-muted" />
        ) : isDay ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {rooms.map((room) => (
              <RoomMonthCalendar key={room.id} room={room} today={today} />
            ))}
          </div>
        ) : (
          <>
            {/* Lần hiện đầu không chạy hiệu ứng; popLayout cho trang cũ nằm đè (absolute) khi trượt ra */}
            <div className="relative overflow-hidden rounded-3xl">
              <AnimatePresence initial={false} mode="popLayout" custom={direction}>
                <m.div
                  key={`${mode}-${roomsPerPage}-${current}`}
                  custom={direction}
                  variants={SLIDE}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 1, ease: [0.32, 0.72, 0, 1] }}
                >
                  <SlotGrid
                    rooms={pageRooms}
                    days={days}
                    now={now}
                    selected={selected ? [selected] : []}
                    onSelect={(next) =>
                      setSelected((prev) =>
                        prev?.roomId === next.roomId &&
                        prev.date === next.date &&
                        prev.slotId === next.slotId
                          ? null
                          : next,
                      )
                    }
                  />
                </m.div>
              </AnimatePresence>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <Legend className="border border-primary/30 bg-card">Còn trống</Legend>
                <Legend className="bg-muted">Đã có khách</Legend>
                <Legend className="bg-primary">Đang chọn</Legend>
              </ul>
              {selectedRoom && selectedSlot && selectedDay && (
                <p
                  className="flex items-center gap-2 rounded-full bg-muted/60 py-1 pr-1 pl-4"
                  aria-live="polite"
                >
                  <span>
                    Đã chọn <strong>{selectedRoom.name}</strong> ·{" "}
                    {`${weekdayLabel(selectedDay)} ${shortDate(selectedDay)}`} ·{" "}
                    {`${selectedSlot.start} - ${selectedSlot.end}`}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Bỏ chọn"
                    className="rounded-full"
                    onClick={() => setSelected(null)}
                  >
                    <X aria-hidden />
                  </Button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </section>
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
