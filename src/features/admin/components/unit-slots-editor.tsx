"use client";

import { Dices, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  emptySlot,
  RANDOM_SLOT_DEFAULT,
  RANDOM_SLOT_MAX,
  RANDOM_SLOT_MIN,
  randomSlots,
  type SlotDraft,
} from "../unit-slots";

/** Số khung giờ tối đa của một sân chơi, khớp backend */
const MAX_SLOTS = 48;

const CELL = "h-10 min-w-0 rounded-lg px-3 text-base md:text-base";
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
const SELECT =
  "h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Chọn giờ theo 24 giờ (giờ Việt Nam, 14:00): hai ô chọn giờ và phút thay cho `input type="time"` vì ô đó theo
 * định dạng AM/PM của máy. Phút cách 5; phút lẻ đã lưu vẫn hiện được.
 */
function TimeSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [hour = "06", minute = "00"] = value.split(":");
  const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-1 items-center gap-1">
      <select
        aria-label={`${label}, giờ`}
        value={hour}
        onChange={(event) => onChange(`${event.target.value}:${minute}`)}
        className={SELECT}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span aria-hidden>:</span>
      <select
        aria-label={`${label}, phút`}
        value={minute}
        onChange={(event) => onChange(`${hour}:${event.target.value}`)}
        className={SELECT}
      >
        {minutes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Bộ soạn khung giờ của một sân chơi (như phần "khung giờ và giá" của sân ở 365sport): mỗi hàng là một khung giờ cố định
 * (giờ bắt đầu, giờ kết thúc, nhãn) kèm MỘT giá cho cả khung. Khách đặt đúng khung này, không đặt giờ tự do. Giờ kết thúc nhỏ
 * hơn giờ bắt đầu (vd 22:00 - 02:00) là khung qua đêm. Có "Đặt giá ngẫu nhiên" để sinh nhanh một bộ khung 1 giờ gợi ý.
 */
export function UnitSlotsEditor({
  value,
  onChange,
  label,
}: {
  value: SlotDraft[];
  onChange: (next: SlotDraft[]) => void;
  /** Tên cho trình đọc màn hình, vd "Khung giờ của Sân 2" */
  label: string;
}) {
  const [randomCount, setRandomCount] = useState(String(RANDOM_SLOT_DEFAULT));

  const patchRow = (key: string, patch: Partial<SlotDraft>) =>
    onChange(value.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const addRow = () => {
    const last = value[value.length - 1];
    onChange([
      ...value,
      emptySlot(last ? { start: last.end, end: last.end, price: last.price } : {}),
    ]);
  };

  const fillRandom = () => {
    if (
      value.length > 0 &&
      !window.confirm("Thay các khung giờ hiện có bằng bộ khung ngẫu nhiên?")
    ) {
      return;
    }
    onChange(randomSlots(Number(randomCount)));
  };

  return (
    <div className="flex flex-col gap-4" role="group" aria-label={label}>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-muted/50 p-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${label}-random`} className="text-xs text-muted-foreground">
            Số khung giờ ngẫu nhiên ({RANDOM_SLOT_MIN} đến {RANDOM_SLOT_MAX})
          </label>
          <Input
            id={`${label}-random`}
            inputMode="numeric"
            value={randomCount}
            onChange={(event) => setRandomCount(event.target.value)}
            className={`${CELL} w-28`}
          />
        </div>
        <Button type="button" variant="outline" onClick={fillRandom} className="h-10 rounded-full">
          <Dices aria-hidden />
          Đặt giá ngẫu nhiên
        </Button>
        <p className="text-xs text-muted-foreground">
          Sinh các khung 1 giờ liền nhau trong 05:00 đến 22:00, giá thường 100.000 đến 180.000 và
          giờ cao điểm 17:00 đến 21:00 200.000 đến 300.000.
        </p>
      </div>

      {value.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có khung giờ nào.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {value.map((row, index) => (
            <li
              key={row.key}
              className="grid items-end gap-3 rounded-2xl border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_2.5rem]"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs text-muted-foreground">Từ</span>
                <TimeSelect
                  label={`Khung giờ ${index + 1}, giờ bắt đầu`}
                  value={row.start}
                  onChange={(next) => patchRow(row.key, { start: next })}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs text-muted-foreground">Đến</span>
                <TimeSelect
                  label={`Khung giờ ${index + 1}, giờ kết thúc`}
                  value={row.end}
                  onChange={(next) => patchRow(row.key, { end: next })}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={`${row.key}-label`} className="text-xs text-muted-foreground">
                  Nhãn (không bắt buộc)
                </label>
                <Input
                  id={`${row.key}-label`}
                  value={row.label}
                  onChange={(event) => patchRow(row.key, { label: event.target.value })}
                  maxLength={100}
                  placeholder="Ca sáng"
                  className={CELL}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={`${row.key}-price`} className="text-xs text-muted-foreground">
                  Giá cả khung (đồng)
                </label>
                <Input
                  id={`${row.key}-price`}
                  value={row.price}
                  onChange={(event) => patchRow(row.key, { price: event.target.value })}
                  inputMode="numeric"
                  placeholder="350000"
                  className={CELL}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Xoá khung giờ ${index + 1}`}
                onClick={() => onChange(value.filter((item) => item.key !== row.key))}
                className="size-10 rounded-full"
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={value.length >= MAX_SLOTS}
          onClick={addRow}
          className="h-10 rounded-full"
        >
          <Plus aria-hidden />
          Thêm khung giờ
        </Button>
      </div>
    </div>
  );
}
