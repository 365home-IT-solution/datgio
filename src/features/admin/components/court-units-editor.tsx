"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { cn } from "@/lib/utils";
import { cloneDraft, emptyPriceTable, type PriceTableDraft } from "../price-table";
import { CONTROL } from "./form-fields";
import { PriceTableEditor } from "./price-table-editor";

/** Số sân chơi tối đa của một sân thể thao, khớp backend */
export const MAX_UNITS = 50;

/** Sân chơi đang soạn; `id` có khi đã lưu (giữ id để đặt giờ về sau không mất liên kết) */
export type UnitDraft = {
  key: string;
  id?: number;
  name: string;
  priceMode: "shared" | "own";
  priceTable: PriceTableDraft | null;
};

let counter = 0;
export const newUnitKey = () => `unit-${++counter}`;

/** Tên mặc định "Sân n": số nhỏ nhất chưa dùng từ vị trí hiện tại trở đi */
function defaultName(units: UnitDraft[]): string {
  const used = new Set(units.map((unit) => unit.name.trim().toLowerCase()));
  for (let n = units.length + 1; ; n++) {
    if (!used.has(`sân ${n}`)) return `Sân ${n}`;
  }
}

const MODES = [
  { value: "shared", label: "Bảng giá chung" },
  { value: "own", label: "Bảng giá riêng" },
] as const;

/**
 * Số lượng sân chơi và từng sân chơi: nhập số lượng thì hiện đúng bấy nhiêu thẻ (tên mặc định "Sân 1" …
 * "Sân N", sửa được). Mỗi thẻ chọn dùng bảng giá chung của sân thể thao hay bảng giá riêng (hiện bộ soạn ngay trong thẻ).
 * Giảm số lượng thì bớt từ thẻ cuối.
 */
export function CourtUnitsEditor({
  units,
  onChange,
  common,
}: {
  units: UnitDraft[];
  onChange: (next: UnitDraft[]) => void;
  /** Bảng giá chung hiện tại, để sao chép làm điểm bắt đầu khi chuyển một sân sang bảng giá riêng */
  common: PriceTableDraft;
}) {
  const setCount = (count: number) => {
    if (count < units.length) return onChange(units.slice(0, count));
    const next = [...units];
    while (next.length < count) {
      next.push({
        key: newUnitKey(),
        name: defaultName(next),
        priceMode: "shared",
        priceTable: null,
      });
    }
    onChange(next);
  };

  const patch = (key: string, change: Partial<UnitDraft>) =>
    onChange(units.map((unit) => (unit.key === key ? { ...unit, ...change } : unit)));

  const setMode = (unit: UnitDraft, mode: "shared" | "own") =>
    patch(unit.key, {
      priceMode: mode,
      // Lần đầu chọn riêng: bắt đầu từ bản sao bảng giá chung để chỉnh, đỡ nhập lại
      priceTable:
        mode === "own"
          ? (unit.priceTable ?? cloneDraft(common ?? emptyPriceTable()))
          : unit.priceTable,
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4 rounded-2xl border px-4 py-3">
        <div>
          <p className="text-sm font-medium">Số lượng sân chơi</p>
          <p className="text-sm text-muted-foreground">
            Ví dụ nhập 4 để tạo Sân 1 đến Sân 4; mỗi sân chơi đặt giờ riêng.
          </p>
        </div>
        <QuantityStepper
          value={units.length}
          min={1}
          max={MAX_UNITS}
          label="sân chơi"
          onChange={setCount}
        />
      </div>

      <ul className="grid gap-4 lg:grid-cols-2">
        {units.map((unit, index) => (
          <li
            key={unit.key}
            className={cn(
              "flex flex-col gap-4 rounded-2xl border p-4",
              unit.priceMode === "own" && "lg:col-span-2",
            )}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${unit.key}-name`} className="text-sm font-medium">
                Tên sân chơi {index + 1}
              </Label>
              <Input
                id={`${unit.key}-name`}
                value={unit.name}
                onChange={(event) => patch(unit.key, { name: event.target.value })}
                maxLength={255}
                className={CONTROL}
              />
            </div>
            <div
              role="group"
              aria-label={`Loại bảng giá của ${unit.name || `sân chơi ${index + 1}`}`}
              className="flex flex-col gap-2"
            >
              <ToggleGroup
                type="single"
                value={unit.priceMode}
                onValueChange={(mode) => mode && setMode(unit, mode as "shared" | "own")}
                className="flex-wrap justify-start gap-2"
              >
                {MODES.map((mode) => (
                  <ToggleGroupItem
                    key={mode.value}
                    value={mode.value}
                    className="h-10 rounded-full border px-4 text-sm data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:font-semibold"
                  >
                    {mode.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {unit.priceMode === "shared" && (
                <p className="text-sm text-muted-foreground">
                  Dùng bảng giá chung của sân thể thao ở mục bên dưới.
                </p>
              )}
            </div>
            {unit.priceMode === "own" && unit.priceTable && (
              <PriceTableEditor
                label={`Bảng giá riêng của ${unit.name || `sân chơi ${index + 1}`}`}
                value={unit.priceTable}
                onChange={(next) => patch(unit.key, { priceTable: next })}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
