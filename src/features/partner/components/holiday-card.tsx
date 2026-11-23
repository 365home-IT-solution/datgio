"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangeInputs } from "@/features/partner/components/date-range-inputs";
import { MoneyInput } from "@/features/partner/components/money-input";
import { isDateRangeValid, type CustomHoliday } from "@/features/partner/listing-draft";

/** Một ngày lễ do đối tác tạo: tên, thời gian áp dụng và giá mỗi đêm. */
export function HolidayCard({
  holiday,
  index,
  today,
  onChange,
  onRemove,
}: {
  holiday: CustomHoliday;
  index: number;
  today: string;
  onChange: (patch: Partial<CustomHoliday>) => void;
  onRemove: () => void;
}) {
  const label = holiday.name.trim() || `Ngày lễ ${index + 1}`;
  const badRange = holiday.from !== "" && holiday.to !== "" && !isDateRangeValid(holiday);

  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl border p-4 sm:p-5">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Tên ngày lễ ${index + 1}`}
          value={holiday.name}
          maxLength={40}
          placeholder="Tên ngày lễ, vd Tết Nguyên đán"
          onChange={(event) => onChange({ name: event.target.value })}
          className="h-11 text-base font-medium md:text-base"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          onClick={onRemove}
          aria-label={`Xoá ${label}`}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground" aria-hidden>
            Thời hạn giá
          </span>
          <DateRangeInputs
            label={`Thời hạn giá ${label}`}
            from={holiday.from}
            to={holiday.to}
            min={today}
            onChange={(range) => onChange(range)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground" aria-hidden>
            Giá mỗi đêm
          </span>
          <MoneyInput
            label={`Giá ${label}`}
            value={holiday.price}
            placeholder="vd 900.000"
            onChange={(price) => onChange({ price })}
          />
        </div>
      </div>
      {badRange && (
        <p className="text-sm text-destructive">Ngày kết thúc không được trước ngày bắt đầu.</p>
      )}
    </fieldset>
  );
}
