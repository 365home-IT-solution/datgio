"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/features/partner/components/money-input";
import type { TimeSlot } from "@/features/partner/listing-draft";

/** Một khung giờ: tên, giờ bắt đầu/kết thúc và giá. */
export function TimeSlotCard({
  slot,
  index,
  onChange,
  onRemove,
}: {
  slot: TimeSlot;
  index: number;
  onChange: (patch: Partial<TimeSlot>) => void;
  onRemove: () => void;
}) {
  const sameTime = slot.start !== "" && slot.start === slot.end;
  const overnight = slot.start !== "" && slot.end !== "" && slot.end < slot.start;
  const label = slot.name.trim() || `Khung giờ ${index + 1}`;

  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl border p-4 sm:p-5">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Tên khung giờ ${index + 1}`}
          value={slot.name}
          maxLength={30}
          placeholder="Tên khung giờ, vd Qua đêm"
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1.4fr]">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Từ</span>
          <Input
            type="time"
            value={slot.start}
            onChange={(event) => onChange({ start: event.target.value })}
            className="h-11 text-base md:text-base"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Đến</span>
          <Input
            type="time"
            value={slot.end}
            aria-invalid={sameTime || undefined}
            onChange={(event) => onChange({ end: event.target.value })}
            className="h-11 text-base md:text-base"
          />
        </label>
        <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
          <span className="text-sm text-muted-foreground" aria-hidden>
            Giá khung giờ
          </span>
          <MoneyInput
            label={`Giá ${label}`}
            value={slot.price}
            placeholder="vd 250.000"
            onChange={(price) => onChange({ price })}
          />
        </div>
      </div>
      {sameTime && <p className="text-sm text-destructive">Giờ kết thúc phải khác giờ bắt đầu.</p>}
      {overnight && <p className="text-sm text-muted-foreground">Khung giờ qua đêm.</p>}
    </fieldset>
  );
}
