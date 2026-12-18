"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export type FreeSlotFilterState = {
  /** Hôm nay (YYYY-MM-DD, giờ Việt Nam): ngày nhỏ nhất chọn được và ngày mặc định */
  today: string;
  /** Bộ lọc đang áp trên đường dẫn; null là chưa lọc. `failed` là backend không trả được kết quả */
  active: { date: string; timeFrom: string; timeTo: string; failed: boolean } | null;
};

const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/**
 * Tìm sân còn trống theo ngày và khoảng giờ (như tìm sân theo giờ của 365sport): sân có khung giờ trống giao với khoảng
 * giờ chọn thì hiện ra. Lưu vào đường dẫn `?date=&timeFrom=&timeTo=` nên chia sẻ được và giữ nguyên các bộ lọc khác.
 */
export function FreeSlotFilter({ today, active }: FreeSlotFilterState) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [date, setDate] = useState(active?.date ?? today);
  const [timeFrom, setTimeFrom] = useState(active?.timeFrom ?? "18:00");
  const [timeTo, setTimeTo] = useState(active?.timeTo ?? "20:00");
  const [error, setError] = useState("");

  const go = (params: URLSearchParams) => {
    const text = params.toString();
    router.push(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };

  const apply = () => {
    if (!date || date < today) return setError("Chọn ngày từ hôm nay trở đi.");
    if (!timeFrom || !timeTo || timeFrom >= timeTo) {
      return setError("Giờ bắt đầu phải trước giờ kết thúc.");
    }
    setError("");
    const params = new URLSearchParams(search.toString());
    params.set("date", date);
    params.set("timeFrom", timeFrom);
    params.set("timeTo", timeTo);
    go(params);
  };

  const clear = () => {
    const params = new URLSearchParams(search.toString());
    for (const name of ["date", "timeFrom", "timeTo"]) params.delete(name);
    setError("");
    go(params);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      aria-label="Tìm sân còn trống"
      className="mt-3 border-t border-gray-100 pt-3"
    >
      <p className="text-xs font-semibold text-gray-700">Tìm sân còn trống</p>
      <div className="mt-2 grid grid-cols-[1fr_auto_auto] items-center gap-2">
        <input
          type="date"
          value={date}
          min={today}
          onChange={(event) => setDate(event.target.value)}
          aria-label="Ngày chơi"
          className="h-9 min-w-0 rounded-lg border border-gray-200 px-2 text-sm text-gray-800"
        />
        <input
          type="time"
          step={1800}
          value={timeFrom}
          onChange={(event) => setTimeFrom(event.target.value)}
          aria-label="Từ giờ"
          className="h-9 rounded-lg border border-gray-200 px-2 text-sm text-gray-800"
        />
        <input
          type="time"
          step={1800}
          value={timeTo}
          onChange={(event) => setTimeTo(event.target.value)}
          aria-label="Đến giờ"
          className="h-9 rounded-lg border border-gray-200 px-2 text-sm text-gray-800"
        />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Button type="submit" size="sm" className="h-8 rounded-full px-4 text-xs">
          Tìm sân trống
        </Button>
        {active && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clear}
            className="h-8 rounded-full px-3 text-xs text-gray-600"
          >
            Bỏ lọc
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-500">
          {error}
        </p>
      )}
      {active && (
        <p role="status" className="mt-2 text-xs text-gray-600">
          {active.failed
            ? "Chưa lọc được sân trống lúc này, đang hiện tất cả sân. Vui lòng thử lại."
            : `Đang lọc sân còn trống ${active.timeFrom} - ${active.timeTo} ngày ${dayMonth(active.date)}.`}
        </p>
      )}
    </form>
  );
}
