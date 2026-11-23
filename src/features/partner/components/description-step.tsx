"use client";

import { CountedTextarea } from "@/features/partner/components/counted-textarea";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { DESCRIPTION_MAX } from "@/features/partner/listing-draft";

/** Phần mô tả chỗ ở (đã điền sẵn câu gợi ý từ điểm nổi bật). */
export function DescriptionStep() {
  const description = useListing((state) => state.description);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading
        title="Tạo phần mô tả"
        description="Chia sẻ những điều tạo nên nét đặc biệt cho chỗ ở của bạn."
      />
      <CountedTextarea
        label="Mô tả chỗ ở"
        value={description}
        max={DESCRIPTION_MAX}
        onChange={(value) => update({ description: value })}
        className="min-h-64"
      />
    </div>
  );
}
