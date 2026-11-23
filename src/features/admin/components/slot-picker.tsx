"use client";

import { Check, LoaderCircle, Moon, SunMedium, X } from "lucide-react";
import { useEffect, useState } from "react";
import { loadRoomCalendar } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { compactPrice } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { CalendarSlot, RoomCalendar } from "@/types/admin";

export type PickedSlot = { slot: CalendarSlot; date: string };

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "2026-11-17" → { weekday: "T3", short: "17/11" } (tính theo lịch, không phụ thuộc múi giờ máy) */
function dayLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return {
    weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
    short: `${date.slice(8)}/${date.slice(5, 7)}`,
  };
}

/**
 * Lịch chọn khung giờ của một phòng cho admin, cùng kiểu với bảng "Lịch đặt phòng" ở trang chủ: mỗi
 * hàng là một ngày (14 ngày tới), mỗi cột là một khung giờ, ô hiện giá; khung đã có khách tô xám,
 * khung đang chọn tô màu chính. Khung đã bắt đầu vẫn chọn được để nhập đơn bù.
 */
export function SlotPicker({
  roomId,
  selected,
  onSelect,
}: {
  roomId: string;
  /** Khung đang chọn (theo thời điểm nhận phòng), null nếu chưa chọn hoặc đang nhập tay */
  selected: { startAt: string; endAt: string } | null;
  onSelect: (pick: PickedSlot | null) => void;
}) {
  const [calendar, setCalendar] = useState<RoomCalendar | null>(null);
  // Phòng nào tải lỗi: đổi sang phòng khác thì không còn báo lỗi của phòng cũ
  const [failedFor, setFailedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    loadRoomCalendar(roomId)
      .then((result) => {
        if (cancelled) return;
        setCalendar(result);
        setFailedFor(result === null ? roomId : null);
      })
      .catch(() => {
        if (!cancelled) setFailedFor(roomId);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  if (!roomId) {
    return (
      <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Chọn phòng để xem lịch trống.
      </p>
    );
  }
  // Đang tải = chưa có lịch của đúng phòng này
  if (calendar?.room.id !== roomId) {
    return failedFor === roomId ? (
      <p role="alert" className="rounded-2xl border p-6 text-center text-sm text-destructive">
        Không tải được lịch của phòng. Bạn vẫn có thể nhập ngày giờ bằng tay bên dưới.
      </p>
    ) : (
      <div className="flex h-48 items-center justify-center rounded-2xl border text-muted-foreground">
        <LoaderCircle aria-label="Đang tải lịch" className="size-6 animate-spin" />
      </div>
    );
  }

  const columns = Math.max(0, ...calendar.days.map((day) => day.slots.length));
  const header = calendar.days.find((day) => day.slots.length === columns)?.slots ?? [];
  const isSelected = (slot: CalendarSlot) =>
    selected?.startAt === slot.startAt && selected.endAt === slot.endAt;

  return (
    <div className="flex flex-col gap-3">
      <div className="max-h-[27rem] overflow-auto overscroll-contain rounded-2xl border bg-card">
        <table className="w-full border-separate border-spacing-x-1.5 border-spacing-y-0 px-2 pb-2 text-sm">
          <caption className="sr-only">Lịch khung giờ của phòng {calendar.room.name}</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky top-0 left-0 z-30 w-16 bg-card text-xs font-semibold text-muted-foreground uppercase"
              >
                Ngày
              </th>
              {header.map((slot) => (
                <th
                  key={slot.id}
                  scope="col"
                  className="sticky top-0 z-20 bg-card pt-3 pb-2 text-xs leading-tight font-semibold whitespace-nowrap"
                >
                  <span className="block">
                    {slot.start} - {slot.end}
                  </span>
                  <span className="mt-0.5 flex items-center justify-center gap-1 font-medium text-muted-foreground">
                    {slot.overnight ? (
                      <>
                        <Moon aria-hidden className="size-3.5 text-primary" />
                        Qua đêm
                      </>
                    ) : (
                      <SunMedium aria-hidden className="size-3.5 text-warning" />
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {calendar.days.map((day, index) => {
              const label = dayLabel(day.date);
              return (
                <tr key={day.date}>
                  <th scope="row" className="sticky left-0 z-10 bg-card py-1 text-center">
                    <span className="block rounded-2xl bg-muted/70 px-1 py-1">
                      <span className="block text-sm font-bold">{label.weekday}</span>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {index === 0 ? "Hôm nay" : label.short}
                      </span>
                    </span>
                  </th>
                  {Array.from({ length: columns }, (_, column) => {
                    const slot = day.slots[column];
                    if (!slot) return <td key={column} />;
                    const picked = isSelected(slot);
                    const booked = slot.status === "booked";
                    return (
                      <td key={slot.id} className="py-1">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={booked}
                          aria-pressed={picked}
                          aria-label={`${label.weekday} ${label.short}, ${slot.start} - ${slot.end}: ${booked ? "đã có khách" : slot.status === "past" ? "đã bắt đầu" : "còn trống"}`}
                          onClick={() => onSelect(picked ? null : { slot, date: day.date })}
                          className={cn(
                            "h-10 w-full min-w-20 rounded-full px-2.5 text-xs font-medium tabular-nums transition-colors",
                            picked
                              ? "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                              : "border-primary/30 bg-card hover:border-primary hover:bg-card",
                            booked &&
                              "border-transparent bg-muted text-muted-foreground disabled:opacity-100",
                            slot.status === "past" && !picked && "text-muted-foreground",
                          )}
                        >
                          {picked ? (
                            <Check aria-hidden className="size-4" />
                          ) : booked ? (
                            "Đã đặt"
                          ) : (
                            compactPrice(slot.price)
                          )}
                        </Button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <Legend className="border border-primary/30 bg-card">Còn trống (giá)</Legend>
          <Legend className="bg-muted">Đã có khách</Legend>
          <Legend className="bg-primary">Đang chọn</Legend>
        </ul>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs hover:bg-accent"
          >
            <X aria-hidden className="size-3.5" />
            Bỏ chọn khung giờ
          </button>
        )}
      </div>
      {calendar.usesDefaultSlots && (
        <p className="text-xs text-muted-foreground">
          Phòng này chưa cài khung giờ riêng nên đang dùng khung giờ mặc định và giá phòng.
        </p>
      )}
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
