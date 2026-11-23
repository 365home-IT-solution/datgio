"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { DateRangeInputs } from "@/features/partner/components/date-range-inputs";
import { PercentInput } from "@/features/partner/components/percent-input";
import {
  discountedPrice,
  formatPrice,
  isSlotDiscountValid,
  type SlotDiscount,
  type TimeSlot,
} from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

/** Lưới cột dùng chung cho dòng tiêu đề và từng dòng của bảng giảm giá khung giờ. */
export const SLOT_DISCOUNT_GRID =
  "sm:grid sm:grid-cols-[minmax(0,1.3fr)_5rem_minmax(0,2fr)_minmax(0,1fr)] sm:items-center sm:gap-4";

/** Một dòng: chọn khung giờ → nhập % giảm → nhập thời hạn; cột cuối hiện giá sau giảm. */
export function SlotDiscountRow({
  slot,
  discount,
  today,
  onToggle,
  onChange,
}: {
  slot: TimeSlot;
  discount: SlotDiscount | undefined;
  today: string;
  onToggle: (on: boolean) => void;
  onChange: (discount: SlotDiscount) => void;
}) {
  const enabled = discount !== undefined;
  const checkboxId = `slot-discount-${slot.id}`;
  const price = slot.price ?? 0;
  const invalid = enabled && !isSlotDiscountValid(discount);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border-2 p-4 transition-colors sm:gap-4",
        SLOT_DISCOUNT_GRID,
        enabled ? "border-foreground bg-muted" : "border-border",
      )}
    >
      <label htmlFor={checkboxId} className="flex cursor-pointer items-center gap-3">
        <Checkbox
          id={checkboxId}
          checked={enabled}
          onCheckedChange={(checked) => onToggle(checked === true)}
          className="size-6 rounded-md [&_svg]:size-4"
        />
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">{slot.name}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {slot.start}–{slot.end} · {formatPrice(price)}
          </span>
        </span>
      </label>

      <div className="flex items-center justify-between gap-3 sm:block">
        <span className="text-sm text-muted-foreground sm:hidden">Giảm</span>
        <PercentInput
          label={`Phần trăm giảm: ${slot.name}`}
          value={discount?.percent ?? 0}
          disabled={!enabled}
          invalid={enabled && discount.percent === 0}
          onChange={(percent) => discount && onChange({ ...discount, percent })}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground sm:hidden">Thời hạn</span>
        <DateRangeInputs
          label={`Thời hạn giảm giá ${slot.name}`}
          from={discount?.from ?? ""}
          to={discount?.to ?? ""}
          min={today}
          disabled={!enabled}
          onChange={(range) => discount && onChange({ ...discount, ...range })}
        />
      </div>

      <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-end sm:gap-0">
        <span className="text-sm text-muted-foreground sm:hidden">Giá sau giảm</span>
        {enabled && discount.percent > 0 ? (
          <span className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
            <span className="font-semibold tabular-nums">
              {formatPrice(discountedPrice(price, discount.percent))}
            </span>
            <span className="text-sm text-muted-foreground tabular-nums line-through">
              {formatPrice(price)}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">Không giảm</span>
        )}
      </div>

      {invalid && (
        <p className="text-sm text-destructive sm:col-span-4">
          Nhập mức giảm từ 1% đến 90% và thời hạn có ngày kết thúc không trước ngày bắt đầu.
        </p>
      )}
    </div>
  );
}
