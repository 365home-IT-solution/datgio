"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ApplyChips } from "@/features/partner/components/apply-chips";
import { DateRangeInputs } from "@/features/partner/components/date-range-inputs";
import { PercentInput } from "@/features/partner/components/percent-input";
import {
  ALL_WEEKDAYS,
  DISCOUNTS,
  isDateRangeValid,
  WEEKDAYS,
  type CustomHoliday,
  type StayDiscount,
  type WeekdayId,
} from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

const WEEKDAY_OPTIONS = WEEKDAYS.map((day) => ({ id: day.id, label: day.short, title: day.label }));

/** Một ưu đãi theo ngày: bật/tắt, % giảm; khi bật thì nhập thời hạn và chọn áp dụng vào thứ/ngày lễ. */
export function StayDiscountCard({
  item,
  discount,
  holidays,
  today,
  onToggle,
  onChange,
  onEditHolidays,
}: {
  item: (typeof DISCOUNTS)[number];
  discount: StayDiscount | undefined;
  holidays: CustomHoliday[];
  today: string;
  onToggle: (on: boolean) => void;
  onChange: (discount: StayDiscount) => void;
  onEditHolidays: () => void;
}) {
  const enabled = discount !== undefined;
  const checkboxId = `discount-${item.id}`;
  const noDays = enabled && discount.weekdays.length + discount.holidays.length === 0;
  const badRange =
    enabled && discount.from !== "" && discount.to !== "" && !isDateRangeValid(discount);

  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-2xl border-2 p-4 transition-colors",
        enabled ? "border-foreground bg-muted" : "border-border",
      )}
    >
      <div className="flex items-center gap-4">
        <PercentInput
          label={`Phần trăm giảm: ${item.label}`}
          value={discount?.percent ?? item.suggested}
          disabled={!enabled}
          invalid={enabled && discount.percent === 0}
          onChange={(percent) => discount && onChange({ ...discount, percent })}
        />
        <label htmlFor={checkboxId} className="flex flex-1 cursor-pointer flex-col">
          <span className="font-medium">{item.label}</span>
          <span className="text-sm text-muted-foreground">{item.description}</span>
        </label>
        <Checkbox
          id={checkboxId}
          checked={enabled}
          onCheckedChange={(checked) => onToggle(checked === true)}
          className="size-6 rounded-md [&_svg]:size-4"
        />
      </div>

      {enabled && (
        <div className="flex flex-col gap-4 border-t border-foreground/10 pt-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Thời hạn ưu đãi</span>
            <DateRangeInputs
              label={`Thời hạn ${item.label}`}
              from={discount.from}
              to={discount.to}
              min={today}
              onChange={(range) => onChange({ ...discount, ...range })}
            />
            {badRange && (
              <p className="text-sm text-destructive">
                Ngày kết thúc không được trước ngày bắt đầu.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Áp dụng vào các thứ</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => onChange({ ...discount, weekdays: ALL_WEEKDAYS })}
              >
                Cả tuần
              </Button>
            </div>
            <ApplyChips
              label={`Các thứ áp dụng ${item.label}`}
              options={WEEKDAY_OPTIONS}
              value={discount.weekdays}
              onChange={(weekdays) => onChange({ ...discount, weekdays: weekdays as WeekdayId[] })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Áp dụng vào ngày lễ</span>
            {holidays.length > 0 ? (
              <ApplyChips
                label={`Ngày lễ áp dụng ${item.label}`}
                options={holidays.map((holiday, index) => ({
                  id: holiday.id,
                  label: holiday.name.trim() || `Ngày lễ ${index + 1}`,
                }))}
                value={discount.holidays}
                onChange={(ids) => onChange({ ...discount, holidays: ids })}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Chưa có ngày lễ nào.{" "}
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={onEditHolidays}
                >
                  Tạo ngày lễ ở bước đặt giá
                </Button>
              </p>
            )}
          </div>

          {noDays && (
            <p className="text-sm text-destructive">
              Chọn ít nhất một thứ hoặc một ngày lễ để áp dụng ưu đãi.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
