"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD } from "@/features/partner/components/step-heading";
import {
  INTERACTION_OPTIONS,
  type InteractionId,
  type Listing,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Đặt cùng một tuỳ chọn tương tác với khách cho nhiều bài đăng. */
export function BulkInteractionForm({
  listings,
  onSaved,
}: {
  listings: Listing[];
  onSaved: () => void;
}) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  const [interaction, setInteraction] = useState<InteractionId | null>(
    listings[0]?.guide.interaction ?? null,
  );

  return (
    <div className="flex flex-col gap-5">
      <ToggleGroup
        type="single"
        spacing={3}
        value={interaction ?? ""}
        onValueChange={(value) => value && setInteraction(value as InteractionId)}
        aria-label="Tuỳ chọn tương tác"
        className="grid w-full grid-cols-1 items-stretch"
      >
        {INTERACTION_OPTIONS.map((option) => (
          <ToggleGroupItem key={option.id} value={option.id} className={CHOICE_CARD}>
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-medium">{option.label}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {option.description}
              </span>
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button
        type="button"
        className="h-12 rounded-xl text-base"
        disabled={interaction === null}
        onClick={() => {
          listings.forEach((listing) => updateGuide(listing.id, { interaction }));
          onSaved();
        }}
      >
        Lưu cho {listings.length} bài đăng
      </Button>
    </div>
  );
}
