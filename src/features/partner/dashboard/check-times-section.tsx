"use client";

import { Input } from "@/components/ui/input";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import { useListing } from "@/features/partner/listing-store";

/** Giờ nhận – trả phòng (cho thuê theo ngày). Đọc/ghi qua store bài đăng đang chỉnh sửa. */
export function CheckTimesSection() {
  const daily = useListing((state) => state.daily);
  const update = useListing((state) => state.update);
  return (
    <EditorSection
      title="Giờ nhận và trả phòng"
      description="Khách nhận phòng từ giờ nhận phòng và trả phòng trước giờ trả phòng."
    >
      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        <label className="flex flex-col gap-2">
          <span className="font-medium">Giờ nhận phòng</span>
          <Input
            type="time"
            value={daily.checkIn}
            onChange={(event) => update({ daily: { ...daily, checkIn: event.target.value } })}
            className="h-12 text-base md:text-base"
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-medium">Giờ trả phòng</span>
          <Input
            type="time"
            value={daily.checkOut}
            onChange={(event) => update({ daily: { ...daily, checkOut: event.target.value } })}
            className="h-12 text-base md:text-base"
          />
        </label>
      </div>
    </EditorSection>
  );
}
