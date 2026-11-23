"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD } from "@/features/partner/components/step-heading";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import {
  INTERACTION_OPTIONS,
  type ArrivalGuide,
  type InteractionId,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Mức độ tương tác với khách trong thời gian ở. */
export function InteractionSection({
  listingId,
  guide,
}: {
  listingId: string;
  guide: ArrivalGuide;
}) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  return (
    <EditorSection
      title="Tuỳ chọn tương tác"
      description="Cho khách biết bạn muốn tương tác với họ như thế nào trong thời gian ở."
    >
      <ToggleGroup
        type="single"
        spacing={3}
        value={guide.interaction ?? ""}
        onValueChange={(value) =>
          value && updateGuide(listingId, { interaction: value as InteractionId })
        }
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
    </EditorSection>
  );
}
