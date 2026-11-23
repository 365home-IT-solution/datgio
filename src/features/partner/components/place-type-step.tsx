"use client";

import { DoorOpen, Home, type LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD, StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { PLACE_TYPES, type PlaceType } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

const ICONS: Record<PlaceType, LucideIcon> = { entire: Home, room: DoorOpen };

/** Khách được sử dụng loại chỗ ở nào: Nguyên căn / Một phòng. */
export function PlaceTypeStep() {
  const value = useListing((state) => state.placeType);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading title="Khách sẽ được sử dụng loại chỗ ở nào?" />
      <ToggleGroup
        type="single"
        orientation="vertical"
        spacing={3}
        value={value ?? ""}
        onValueChange={(id) => id && update({ placeType: id as PlaceType })}
        aria-label="Loại chỗ ở"
        className="w-full"
      >
        {PLACE_TYPES.map((type) => {
          const Icon = ICONS[type.id];
          return (
            <ToggleGroupItem
              key={type.id}
              value={type.id}
              className={cn(CHOICE_CARD, "flex-row items-center")}
            >
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-lg font-semibold">{type.label}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {type.description}
                </span>
              </span>
              <Icon aria-hidden strokeWidth={1.5} />
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </div>
  );
}
