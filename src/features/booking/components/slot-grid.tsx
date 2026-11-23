"use client";

import { Check, Moon, SunMedium } from "lucide-react";
import Image from "next/image";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import {
  dateKey,
  hasSlotStarted,
  isOvernight,
  isSlotBooked,
  shortDate,
  weekdayLabel,
  type BookableRoom,
  type RoomSlot,
} from "@/features/booking/room-availability";
import { cn } from "@/lib/utils";

export type SlotSelection = { roomId: string; date: string; slotId: string };

const slotLabel = (slot: RoomSlot) => `${slot.start} - ${slot.end}`;

/** Cột rỗng giữa hai phòng: đường kẻ dọc phân cách (khoảng cách hai bên do border-spacing) */
const DIVIDER = "w-0 border-l p-0";

const TIME_HEADER =
  "sticky top-0 left-0 z-30 w-12 bg-card text-[11px] font-semibold text-muted-foreground uppercase sm:w-20 sm:text-xs";

/**
 * Bảng khung giờ của một nhóm phòng: dòng là ngày, cột là khung giờ của từng phòng, các phòng cách
 * nhau bằng đường kẻ dọc. Tiêu đề và cột ngày dính khi cuộn; màn hình hẹp thì cuộn ngang.
 */
export function SlotGrid({
  rooms,
  days,
  now,
  selected,
  onSelect,
  showRoomNames = true,
}: {
  rooms: BookableRoom[];
  days: Date[];
  now: Date;
  /** Các khung đang chọn (chọn một hay nhiều do component cha quyết định) */
  selected: SlotSelection[];
  onSelect: (selection: SlotSelection) => void;
  /** Dòng tên phòng trên đầu bảng; tắt khi bảng chỉ có một phòng đã có tiêu đề riêng */
  showRoomNames?: boolean;
}) {
  return (
    <div className="max-h-[30rem] overflow-auto overscroll-contain rounded-3xl border bg-card">
      <table className="w-full border-separate border-spacing-x-1 border-spacing-y-0 px-1 pb-2 text-sm sm:border-spacing-x-1.5 sm:px-2">
        <caption className="sr-only">Lịch trống theo khung giờ</caption>
        <thead>
          {showRoomNames && (
            <tr>
              <th rowSpan={2} scope="col" className={TIME_HEADER}>
                Thời gian
              </th>
              {rooms.map((room, roomIndex) => (
                <Fragment key={room.id}>
                  {roomIndex > 0 && (
                    <th
                      aria-hidden
                      rowSpan={2}
                      className={cn(DIVIDER, "sticky top-0 z-20 bg-card")}
                    />
                  )}
                  <th
                    colSpan={room.slots.length}
                    scope="colgroup"
                    className="sticky top-0 z-20 h-10 bg-card pt-2 text-sm font-bold italic sm:text-base"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {room.name}
                      {room.flashSale && (
                        <Image
                          src="/icons/flash-sale.png"
                          alt="Flash Sale"
                          width={28}
                          height={28}
                          className="size-7 mix-blend-multiply dark:mix-blend-normal"
                        />
                      )}
                    </span>
                  </th>
                </Fragment>
              ))}
            </tr>
          )}
          <tr>
            {!showRoomNames && (
              <th scope="col" className={TIME_HEADER}>
                Thời gian
              </th>
            )}
            {rooms.map((room) =>
              room.slots.map((slot) => (
                <th
                  key={`${room.id}-${slot.id}`}
                  scope="col"
                  className={cn(
                    "sticky z-20 bg-card pt-1 pb-2 text-[11px] leading-tight font-semibold whitespace-nowrap sm:text-xs",
                    showRoomNames ? "top-10" : "top-0 pt-3",
                  )}
                >
                  {/* Màn hình nhỏ: giờ bắt đầu / kết thúc xếp hai dòng cho cột hẹp */}
                  <span className="block sm:inline">{slot.start}</span>
                  <span className="hidden sm:inline"> - </span>
                  <span className="block sm:inline">{slot.end}</span>
                  <span className="mt-0.5 flex items-center justify-center gap-1 font-medium">
                    {isOvernight(slot) ? (
                      <>
                        <Moon aria-hidden className="size-3.5 text-primary" />
                        <span className="sr-only text-primary sm:not-sr-only">(Qua đêm)</span>
                      </>
                    ) : (
                      <SunMedium aria-hidden className="size-3.5 text-warning" />
                    )}
                  </span>
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const date = dateKey(day);
            return (
              <tr key={date}>
                <th scope="row" className="sticky left-0 z-10 bg-card py-1 text-center">
                  <span className="block rounded-2xl bg-muted/60 px-1 py-1 sm:px-2">
                    <span className="block font-bold">{weekdayLabel(day)}</span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {shortDate(day)}
                    </span>
                  </span>
                </th>
                {rooms.map((room, roomIndex) => (
                  <Fragment key={room.id}>
                    {roomIndex > 0 && <td aria-hidden className={DIVIDER} />}
                    {room.slots.map((slot) => {
                      const booked = isSlotBooked(room, day, slot);
                      const started = hasSlotStarted(day, slot, now);
                      const isSelected = selected.some(
                        (item) =>
                          item.roomId === room.id && item.date === date && item.slotId === slot.id,
                      );
                      const status = booked ? "đã có khách" : started ? "đã qua" : "còn trống";
                      return (
                        <td key={slot.id} className="py-1">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={booked || started}
                            aria-pressed={isSelected}
                            aria-label={`${room.name}, ${weekdayLabel(day)} ${shortDate(day)}, ${slotLabel(slot)}: ${status}`}
                            onClick={() => onSelect({ roomId: room.id, date, slotId: slot.id })}
                            className={cn(
                              "h-8 w-full min-w-13 rounded-full px-1 text-[11px] font-medium transition-colors duration-200 sm:h-9 sm:min-w-20 sm:px-2.5 sm:text-xs",
                              isSelected
                                ? "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                                : "border-primary/30 bg-card hover:border-primary hover:bg-card",
                              booked &&
                                "border-transparent bg-muted text-muted-foreground disabled:opacity-100",
                              !booked && started && "disabled:opacity-40",
                            )}
                          >
                            {isSelected ? (
                              <Check aria-hidden className="size-4" />
                            ) : booked ? (
                              "Đã đặt"
                            ) : null}
                          </Button>
                        </td>
                      );
                    })}
                  </Fragment>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
