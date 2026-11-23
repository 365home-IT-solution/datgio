"use client";

import { CalendarDays, Clock, type LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD, StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { PRICING_MODES, type PricingMode } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

const ICONS: Record<PricingMode, LucideIcon> = { hourly: Clock, daily: CalendarDays };

/** Chọn một trong hai cách tính giá: theo khung giờ hoặc theo ngày. */
export function PricingModeStep() {
  const mode = useListing((state) => state.pricingMode);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading
        title="Bạn muốn cho khách thuê theo cách nào?"
        description="Chỉ chọn một cách tính giá. Bạn có thể đổi lại sau."
      />
      <ToggleGroup
        type="single"
        spacing={3}
        value={mode ?? ""}
        onValueChange={(value) => value && update({ pricingMode: value as PricingMode })}
        aria-label="Cách tính giá"
        className="grid w-full grid-cols-1 items-stretch"
      >
        {PRICING_MODES.map((item) => {
          const Icon = ICONS[item.id];
          return (
            <ToggleGroupItem
              key={item.id}
              value={item.id}
              className={cn(CHOICE_CARD, "flex-row items-center justify-between gap-6 p-6")}
            >
              <span className="flex flex-col gap-1">
                <span className="text-lg font-medium">{item.label}</span>
                <span className="font-normal text-muted-foreground">{item.description}</span>
              </span>
              <Icon aria-hidden strokeWidth={1.5} className="size-9 shrink-0" />
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </div>
  );
}
