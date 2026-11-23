"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangeInputs } from "@/features/partner/components/date-range-inputs";
import { PercentInput } from "@/features/partner/components/percent-input";
import {
  SLOT_DISCOUNT_GRID,
  SlotDiscountRow,
} from "@/features/partner/components/slot-discount-row";
import { useListing } from "@/features/partner/listing-store";
import {
  DEFAULT_DISCOUNT_DAYS,
  isSlotDiscountValid,
  SUGGESTED_SLOT_DISCOUNT,
  toDateValue,
  type SlotDiscount,
} from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

function defaultDiscount(): SlotDiscount {
  const today = new Date();
  const end = new Date(today);
  end.setDate(end.getDate() + DEFAULT_DISCOUNT_DAYS);
  return { percent: SUGGESTED_SLOT_DISCOUNT, from: toDateValue(today), to: toDateValue(end) };
}

/**
 * Giảm giá theo khung giờ dạng bảng: mỗi dòng một khung (tick → % → thời hạn). Có từ 2 khung trở lên
 * thì thêm thanh "áp dụng nhanh" để đặt cùng mức giảm và thời hạn cho các khung đã chọn.
 */
export function SlotDiscounts() {
  const slots = useListing((state) => state.timeSlots);
  const discounts = useListing((state) => state.slotDiscounts);
  const update = useListing((state) => state.update);
  const [bulk, setBulk] = useState<SlotDiscount>(defaultDiscount);

  const today = toDateValue(new Date());
  const selected = slots.filter((slot) => discounts[slot.id]);
  const allSelected = selected.length === slots.length;

  // Chỉ giữ giảm giá của các khung giờ còn tồn tại
  const save = (next: Record<string, SlotDiscount>) =>
    update({
      slotDiscounts: Object.fromEntries(
        slots.flatMap((s) => (next[s.id] ? [[s.id, next[s.id]]] : [])),
      ),
    });
  const set = (id: string, discount: SlotDiscount | null) => {
    const next = { ...discounts };
    if (discount) next[id] = discount;
    else delete next[id];
    save(next);
  };
  const toggleAll = (on: boolean) =>
    save(
      on
        ? Object.fromEntries(
            slots.map((slot) => [slot.id, discounts[slot.id] ?? defaultDiscount()]),
          )
        : {},
    );
  const applyBulk = () =>
    save({ ...discounts, ...Object.fromEntries(selected.map((slot) => [slot.id, { ...bulk }])) });

  return (
    <div className="flex flex-col gap-4">
      {slots.length > 1 && (
        <section
          aria-labelledby="bulk-discount-title"
          className="flex flex-col gap-3 rounded-2xl bg-muted p-4"
        >
          <h2 id="bulk-discount-title" className="font-medium">
            Áp dụng nhanh cho các khung đã chọn
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <PercentInput
              label="Phần trăm giảm áp dụng nhanh"
              value={bulk.percent}
              onChange={(percent) => setBulk({ ...bulk, percent })}
            />
            <div className="min-w-0 flex-1">
              <DateRangeInputs
                label="Thời hạn áp dụng nhanh"
                from={bulk.from}
                to={bulk.to}
                min={today}
                onChange={(range) => setBulk({ ...bulk, ...range })}
              />
            </div>
            <Button
              type="button"
              className="h-11"
              disabled={selected.length === 0 || !isSlotDiscountValid(bulk)}
              onClick={applyBulk}
            >
              Áp dụng cho {selected.length} khung
            </Button>
          </div>
          {selected.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Tick chọn khung giờ ở bảng bên dưới trước.
            </p>
          )}
        </section>
      )}

      <div
        className={cn(
          "hidden px-4 text-sm font-medium text-muted-foreground sm:grid",
          SLOT_DISCOUNT_GRID,
        )}
      >
        <label className="flex cursor-pointer items-center gap-3">
          <Checkbox
            checked={allSelected ? true : selected.length > 0 ? "indeterminate" : false}
            onCheckedChange={(checked) => toggleAll(checked === true)}
            aria-label="Chọn tất cả khung giờ"
            className="size-6 rounded-md [&_svg]:size-4"
          />
          Khung giờ
        </label>
        <span>Giảm</span>
        <span>Thời hạn</span>
        <span className="text-right">Giá sau giảm</span>
      </div>

      {slots.map((slot) => (
        <SlotDiscountRow
          key={slot.id}
          slot={slot}
          discount={discounts[slot.id]}
          today={today}
          onToggle={(on) => set(slot.id, on ? defaultDiscount() : null)}
          onChange={(discount) => set(slot.id, discount)}
        />
      ))}
    </div>
  );
}
