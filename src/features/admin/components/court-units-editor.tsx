"use client";

import { QuantityStepper } from "@/components/form/quantity-stepper";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SlotDraft } from "../unit-slots";
import { CONTROL } from "./form-fields";
import { UnitSlotsEditor } from "./unit-slots-editor";

/** Số sân chơi tối đa của một sân thể thao, khớp backend */
export const MAX_UNITS = 50;

/** Sân chơi đang soạn; `id` có khi đã lưu (giữ id để đặt giờ về sau không mất liên kết) */
export type UnitDraft = {
  key: string;
  id?: number;
  name: string;
  slots: SlotDraft[];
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

/**
 * Số lượng sân chơi và từng sân chơi: nhập số lượng thì hiện đúng bấy nhiêu thẻ (tên mặc định "Sân 1" … "Sân N", sửa
 * được). Mỗi sân chơi có khung giờ và giá riêng (như 365sport), soạn ngay trong thẻ. Giảm số lượng thì bớt từ thẻ cuối.
 */
export function CourtUnitsEditor({
  units,
  onChange,
}: {
  units: UnitDraft[];
  onChange: (next: UnitDraft[]) => void;
}) {
  const setCount = (count: number) => {
    if (count < units.length) return onChange(units.slice(0, count));
    const next = [...units];
    while (next.length < count) {
      // Sân chơi mới bắt đầu từ khung giờ của sân chơi đầu tiên để đỡ nhập lại
      const first = next[0];
      next.push({
        key: newUnitKey(),
        name: defaultName(next),
        slots: first
          ? first.slots.map((slot) => ({ ...slot, key: `${slot.key}-${next.length}` }))
          : [],
      });
    }
    onChange(next);
  };

  const patch = (key: string, change: Partial<UnitDraft>) =>
    onChange(units.map((unit) => (unit.key === key ? { ...unit, ...change } : unit)));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4 rounded-2xl border px-4 py-3">
        <div>
          <p className="text-sm font-medium">Số lượng sân chơi</p>
          <p className="text-sm text-muted-foreground">
            Ví dụ nhập 4 để tạo Sân 1 đến Sân 4; mỗi sân chơi có khung giờ và giá riêng.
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

      <ul className="flex flex-col gap-4">
        {units.map((unit, index) => (
          <li key={unit.key} className="flex flex-col gap-4 rounded-2xl border p-4">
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
            <UnitSlotsEditor
              label={`Khung giờ của ${unit.name || `sân chơi ${index + 1}`}`}
              value={unit.slots}
              onChange={(next) => patch(unit.key, { slots: next })}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
