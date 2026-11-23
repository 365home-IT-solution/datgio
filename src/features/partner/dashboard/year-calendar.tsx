"use client";

import { Button } from "@/components/ui/button";
import { toDateValue } from "@/features/partner/listing-draft";
import { monthCells, type Listing } from "@/features/partner/partner-data";
import { cn } from "@/lib/utils";

/**
 * Kiểu xem Năm cho thuê theo ngày: 12 tháng thu nhỏ, ngày đóng phòng có nền sọc, ngày có khách có
 * nền màu chủ đạo. Bấm một tháng để mở lịch tháng đó.
 */
export function YearCalendar({
  listing,
  year,
  booked,
  onPickMonth,
}: {
  listing: Listing;
  year: number;
  booked: Map<string, string>;
  onPickMonth: (month: number) => void;
}) {
  const today = toDateValue(new Date());
  const blocked = new Set(listing.blocked);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, month) => {
        const cells = monthCells(year, month);
        const days = cells.flatMap((date) => (date ? [toDateValue(date)] : []));
        const closed = days.filter((key) => blocked.has(key)).length;
        const taken = days.filter((key) => booked.has(key)).length;
        return (
          <Button
            key={month}
            type="button"
            variant="outline"
            onClick={() => onPickMonth(month)}
            aria-label={`Tháng ${month + 1} năm ${year}: ${closed} ngày đóng phòng, ${taken} ngày có khách`}
            className="h-auto flex-col items-stretch gap-2 rounded-2xl p-3 text-left whitespace-normal"
          >
            <span className="font-semibold">Tháng {month + 1}</span>
            <span aria-hidden className="grid grid-cols-7 gap-0.5">
              {cells.map((date, index) => {
                const key = date ? toDateValue(date) : "";
                return (
                  <span
                    key={index}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-sm text-[9px] font-normal tabular-nums",
                      key && key < today && "text-muted-foreground/60",
                      key &&
                        blocked.has(key) &&
                        "bg-[repeating-linear-gradient(135deg,var(--border)_0_2px,transparent_2px_4px)]",
                      key && booked.has(key) && "bg-primary/20",
                      key === today && "bg-foreground text-background",
                    )}
                  >
                    {date?.getDate()}
                  </span>
                );
              })}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {closed || taken ? `${closed} đóng · ${taken} có khách` : "Còn trống"}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
