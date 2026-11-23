"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TimeSlotCard } from "@/features/partner/components/time-slot-card";
import { useListing, useListingApi } from "@/features/partner/listing-store";
import { MAX_TIME_SLOTS, TIME_SLOT_PRESETS, type TimeSlot } from "@/features/partner/listing-draft";

/** Giá theo khung giờ: chọn khung gợi ý hoặc tự tạo, tối đa 5 khung, mỗi khung một giá. */
export function HourlyPricing() {
  const slots = useListing((state) => state.timeSlots);
  const update = useListing((state) => state.update);
  const api = useListingApi();
  const full = slots.length >= MAX_TIME_SLOTS;

  const add = (slot: Omit<TimeSlot, "id" | "price">) =>
    update({ timeSlots: [...slots, { ...slot, id: crypto.randomUUID(), price: null }] });
  const change = (id: string, patch: Partial<TimeSlot>) =>
    update({ timeSlots: slots.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)) });
  const remove = (id: string) => {
    // Xoá luôn giảm giá của khung giờ đó
    const slotDiscounts = { ...api.getState().slotDiscounts };
    delete slotDiscounts[id];
    update({ timeSlots: slots.filter((slot) => slot.id !== id), slotDiscounts });
  };

  const unused = TIME_SLOT_PRESETS.filter(
    (preset) => !slots.some((slot) => slot.name === preset.name),
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Chọn nhanh khung giờ</h2>
        <div className="flex flex-wrap gap-2">
          {unused.map((preset) => (
            <Button
              key={preset.name}
              type="button"
              variant="outline"
              className="h-auto rounded-full px-4 py-2"
              disabled={full}
              onClick={() => add(preset)}
            >
              <Plus />
              {preset.name}
              <span className="text-muted-foreground tabular-nums">
                {preset.start}–{preset.end}
              </span>
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-auto rounded-full px-4 py-2"
            disabled={full}
            onClick={() => add({ name: "", start: "", end: "" })}
          >
            <Plus />
            Tạo khung giờ
          </Button>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {full
            ? `Đã đủ ${MAX_TIME_SLOTS} khung giờ.`
            : `Đã có ${slots.length}/${MAX_TIME_SLOTS} khung giờ.`}
        </p>
      </section>
      {slots.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Khung giờ và giá</h2>
          {slots.map((slot, index) => (
            <TimeSlotCard
              key={slot.id}
              slot={slot}
              index={index}
              onChange={(patch) => change(slot.id, patch)}
              onRemove={() => remove(slot.id)}
            />
          ))}
        </section>
      )}
    </div>
  );
}
