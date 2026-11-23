"use client";

import { CountedTextarea } from "@/features/partner/components/counted-textarea";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { PROPERTY_TYPES, TITLE_MAX } from "@/features/partner/listing-draft";

/** Đặt tiêu đề bài đăng (tối đa 50 ký tự). */
export function TitleStep() {
  const title = useListing((state) => state.title);
  const propertyType = useListing((state) => state.propertyType);
  const update = useListing((state) => state.update);
  const kind = PROPERTY_TYPES.find((type) => type.id === propertyType)?.label.toLowerCase();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading
        title={`Bây giờ, hãy đặt tiêu đề cho ${kind ?? "chỗ ở"} của bạn`}
        description="Tiêu đề ngắn cho hiệu quả tốt nhất. Đừng lo lắng, bạn luôn có thể thay đổi tiêu đề sau."
      />
      <CountedTextarea
        label="Tiêu đề bài đăng"
        value={title}
        max={TITLE_MAX}
        onChange={(value) => update({ title: value.replace(/\n/g, " ") })}
        className="min-h-36"
      />
    </div>
  );
}
