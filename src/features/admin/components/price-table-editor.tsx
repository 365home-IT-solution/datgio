"use client";

import { Dices, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import {
  BASE_COLUMN,
  emptyRow,
  RANDOM_SLOT_DEFAULT,
  RANDOM_SLOT_MAX,
  RANDOM_SLOT_MIN,
  randomRows,
  type PriceRowDraft,
  type PriceTableDraft,
  WEEKDAY_LABELS,
} from "../price-table";
import { PriceTablePreview } from "./price-table-preview";

/** Số cột giá tối đa, khớp backend */
const MAX_COLUMNS = 8;
const MAX_ROWS = 40;

const PRESETS: { label: string; days: number[] }[] = [
  { label: "T2–T6", days: [1, 2, 3, 4, 5] },
  { label: "T7–CN", days: [6, 7] },
  { label: "Cả tuần", days: [1, 2, 3, 4, 5, 6, 7] },
];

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
 * Bộ soạn bảng giá theo khung giờ: mỗi hàng là một khung giờ áp dụng cho các thứ đã chọn, mỗi cột là một loại giá.
 * Cột đầu "Cố định" luôn đứng đầu và không xoá được; có thể thêm cột (vd "Vãng lai") và thêm/xoá hàng. Trên màn
 * hình hẹp bảng cuộn ngang.
 */
export function PriceTableEditor({
  value,
  onChange,
  label,
}: {
  value: PriceTableDraft;
  onChange: (next: PriceTableDraft) => void;
  /** Tên bảng cho trình đọc màn hình, vd "Bảng giá chung", "Bảng giá Sân 2" */
  label: string;
}) {
  const columnCount = value.columns.length;
  const [randomCount, setRandomCount] = useState(String(RANDOM_SLOT_DEFAULT));
  // Cột thứ, khung giờ, các cột giá, nút xoá hàng
  const template = `minmax(250px,1.6fr) 260px repeat(${columnCount}, minmax(130px,1fr)) 40px`;

  const patchRow = (key: string, patch: Partial<PriceRowDraft>) =>
    onChange({
      ...value,
      rows: value.rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    });

  const addColumn = () =>
    onChange({
      columns: [...value.columns, ""],
      rows: value.rows.map((row) => ({ ...row, prices: [...row.prices, ""] })),
    });

  const removeColumn = (index: number) =>
    onChange({
      columns: value.columns.filter((_, i) => i !== index),
      rows: value.rows.map((row) => ({ ...row, prices: row.prices.filter((_, i) => i !== index) })),
    });

  const addRow = () => {
    const last = value.rows.at(-1);
    // Khung giờ mới nối tiếp khung giờ trước; hết ngày rồi thì quay về đầu ngày
    const start = last && last.end !== "00:00" ? last.end : "06:00";
    onChange({
      ...value,
      rows: [
        ...value.rows,
        emptyRow(columnCount, {
          weekdays: last ? [...last.weekdays] : [1, 2, 3, 4, 5, 6, 7],
          start,
          end: start >= "22:00" ? "00:00" : "22:00",
        }),
      ],
    });
  };

  /** Điền ngẫu nhiên như 365sport: thay các khung giờ bằng bộ gợi ý, người dùng xem lại rồi bấm Lưu mới ghi */
  const fillRandom = () => {
    const typed = Number(randomCount);
    const wanted =
      randomCount.trim() === "" || !Number.isFinite(typed) ? RANDOM_SLOT_DEFAULT : typed;
    const count = Math.min(RANDOM_SLOT_MAX, Math.max(RANDOM_SLOT_MIN, Math.trunc(wanted)));
    setRandomCount(String(count));
    onChange({ ...value, rows: randomRows(count, columnCount) });
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={label} className="overflow-x-auto rounded-2xl border">
        <div className="flex min-w-max flex-col">
          <div
            className="grid items-center gap-3 border-b bg-muted/50 px-4 py-3 text-sm font-medium"
            style={{ gridTemplateColumns: template }}
          >
            <span>Thứ</span>
            <span>Khung giờ</span>
            {value.columns.map((name, index) =>
              index === 0 ? (
                <span key="base" title="Cột giá gốc, luôn đứng đầu">
                  {BASE_COLUMN}
                </span>
              ) : (
                <div key={index} className="flex items-center gap-1">
                  <Input
                    value={name}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        columns: value.columns.map((c, i) =>
                          i === index ? event.target.value : c,
                        ),
                      })
                    }
                    maxLength={100}
                    placeholder="Tên cột, vd Vãng lai"
                    aria-label={`Tên cột giá ${index + 1}`}
                    className={cn(CELL, "min-w-0 flex-1")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Xoá cột ${name || index + 1}`}
                    onClick={() => removeColumn(index)}
                    className="size-8 shrink-0 rounded-full"
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              ),
            )}
            <span aria-hidden />
          </div>

          {value.rows.map((row, rowIndex) => (
            <div
              key={row.key}
              className="grid items-start gap-3 border-b px-4 py-3 last:border-b-0"
              style={{ gridTemplateColumns: template }}
            >
              <div className="flex flex-col gap-2">
                <ToggleGroup
                  type="multiple"
                  value={row.weekdays.map(String)}
                  onValueChange={(days) => patchRow(row.key, { weekdays: days.map(Number) })}
                  aria-label={`Các thứ áp dụng, khung giờ ${rowIndex + 1}`}
                  spacing={1}
                  className="flex-nowrap"
                >
                  {WEEKDAY_LABELS.map((day, i) => (
                    <ToggleGroupItem
                      key={day}
                      value={String(i + 1)}
                      className="h-9 min-w-9 rounded-lg border px-0 text-sm data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:font-semibold"
                    >
                      {day}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <div className="flex gap-1">
                  {PRESETS.map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      variant="ghost"
                      onClick={() => patchRow(row.key, { weekdays: preset.days })}
                      className="h-7 rounded-full px-2.5 text-xs text-muted-foreground"
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <TimeSelect
                    value={row.start}
                    onChange={(start) => patchRow(row.key, { start })}
                    label={`Từ giờ, khung giờ ${rowIndex + 1}`}
                  />
                  <span aria-hidden>–</span>
                  <TimeSelect
                    value={row.end}
                    onChange={(end) => patchRow(row.key, { end })}
                    label={`Đến giờ, khung giờ ${rowIndex + 1}`}
                  />
                </div>
                <Input
                  value={row.label}
                  onChange={(event) => patchRow(row.key, { label: event.target.value })}
                  maxLength={100}
                  placeholder="Nhãn, vd Ca sáng"
                  aria-label={`Nhãn khung giờ ${rowIndex + 1}`}
                  className={CELL}
                />
              </div>

              {value.columns.map((name, index) => (
                <div key={index} className="relative">
                  <Input
                    value={row.prices[index] ?? ""}
                    onChange={(event) =>
                      patchRow(row.key, {
                        prices: value.columns.map((_, i) =>
                          i === index ? event.target.value : (row.prices[i] ?? ""),
                        ),
                      })
                    }
                    inputMode="numeric"
                    aria-label={`Giá ${name || `cột ${index + 1}`}, khung giờ ${rowIndex + 1}`}
                    className={cn(CELL, "pr-8")}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                    đ
                  </span>
                </div>
              ))}

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Xoá khung giờ ${rowIndex + 1}`}
                disabled={value.rows.length === 1}
                onClick={() =>
                  onChange({ ...value, rows: value.rows.filter((r) => r.key !== row.key) })
                }
                className="size-10 rounded-full"
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={value.rows.length >= MAX_ROWS}
          onClick={addRow}
          className="h-10 rounded-full px-4"
        >
          <Plus aria-hidden />
          Thêm khung giờ
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={columnCount >= MAX_COLUMNS}
          onClick={addColumn}
          className="h-10 rounded-full px-4"
        >
          <Plus aria-hidden />
          Thêm cột giá
        </Button>
        <div className="flex items-center gap-2">
          <Input
            value={randomCount}
            onChange={(event) => setRandomCount(event.target.value)}
            inputMode="numeric"
            maxLength={2}
            aria-label={`Số khung giờ điền ngẫu nhiên, từ ${RANDOM_SLOT_MIN} đến ${RANDOM_SLOT_MAX}`}
            className="h-10 w-16 rounded-lg px-3 text-center text-base md:text-base"
          />
          <Button
            type="button"
            variant="outline"
            onClick={fillRandom}
            className="h-10 rounded-full px-4"
          >
            <Dices aria-hidden />
            Điền ngẫu nhiên
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Điền ngẫu nhiên thay toàn bộ khung giờ bằng bộ gợi ý ({RANDOM_SLOT_MIN} đến{" "}
          {RANDOM_SLOT_MAX} khung 1 giờ trong 05:00 đến 22:00, giờ cao điểm 17:00 đến 21:00 giá cao
          hơn); chỉ lưu khi bạn bấm Lưu. Giờ kết thúc 00:00 nghĩa là hết ngày. Ô giá trống ở các cột
          thêm nghĩa là không áp dụng.
        </p>
      </div>
      <PriceTablePreview title={label} value={value} />
    </div>
  );
}
