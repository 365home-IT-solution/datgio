"use client";

import { QuantityStepper } from "@/components/form/quantity-stepper";
import { Button } from "@/components/ui/button";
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
  /** Giảm đặt cả ngày: "10%" hoặc số tiền; rỗng là không giảm */
  fullDiscount: string;
  /** Giảm theo số khung giờ: mỗi dòng gồm số khung và phần trăm giảm */
  bulk: { slots: string; discount: string }[];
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
        fullDiscount: first?.fullDiscount ?? "",
        bulk: first ? first.bulk.map((row) => ({ ...row })) : [],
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
            <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3">
              <p className="text-sm font-medium">Giảm giá cho khách đặt nhiều</p>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${unit.key}-full`} className="text-sm">
                  Giảm khi đặt cả ngày
                </Label>
                <Input
                  id={`${unit.key}-full`}
                  value={unit.fullDiscount}
                  onChange={(event) => patch(unit.key, { fullDiscount: event.target.value })}
                  placeholder="Ví dụ 10% hoặc 50000, để trống là không giảm"
                  maxLength={20}
                  className={CONTROL}
                />
                <p className="text-xs text-muted-foreground">
                  Khách đặt đủ mọi khung giờ của sân chơi trong một ngày thì chỉ được giảm mức này
                  (không cộng khuyến mãi và giảm theo số khung).
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-sm">Giảm theo số khung giờ</span>
                {unit.bulk.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex items-center gap-2">
                    <Input
                      value={row.slots}
                      onChange={(event) =>
                        patch(unit.key, {
                          bulk: unit.bulk.map((item, at) =>
                            at === rowIndex ? { ...item, slots: event.target.value } : item,
                          ),
                        })
                      }
                      inputMode="numeric"
                      aria-label="Từ số khung giờ"
                      placeholder="Từ số khung"
                      className={CONTROL}
                    />
                    <Input
                      value={row.discount}
                      onChange={(event) =>
                        patch(unit.key, {
                          bulk: unit.bulk.map((item, at) =>
                            at === rowIndex ? { ...item, discount: event.target.value } : item,
                          ),
                        })
                      }
                      inputMode="decimal"
                      aria-label="Phần trăm giảm"
                      placeholder="Giảm %"
                      className={CONTROL}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 rounded-xl"
                      aria-label="Bỏ dòng"
                      onClick={() =>
                        patch(unit.key, { bulk: unit.bulk.filter((_, at) => at !== rowIndex) })
                      }
                    >
                      Bỏ
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-fit rounded-full"
                  onClick={() =>
                    patch(unit.key, { bulk: [...unit.bulk, { slots: "", discount: "" }] })
                  }
                >
                  Thêm mức giảm
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
