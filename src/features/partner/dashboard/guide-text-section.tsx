"use client";

import { CountedTextarea } from "@/features/partner/components/counted-textarea";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import type { ArrivalGuide } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

type TextField = "directions" | "houseManual";

/** Mục hướng dẫn dạng văn bản (chỉ đường, giới thiệu nhà). */
export function GuideTextSection({
  listingId,
  guide,
  field,
  title,
  description,
  label,
}: {
  listingId: string;
  guide: ArrivalGuide;
  field: TextField;
  title: string;
  description: string;
  label: string;
}) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  return (
    <EditorSection title={title} description={description}>
      <CountedTextarea
        label={label}
        value={guide[field]}
        max={2000}
        onChange={(value) => updateGuide(listingId, { [field]: value })}
        className="min-h-56 text-base md:text-base"
      />
    </EditorSection>
  );
}
