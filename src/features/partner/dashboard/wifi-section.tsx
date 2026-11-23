"use client";

import { Input } from "@/components/ui/input";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import type { ArrivalGuide } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Tên và mật khẩu Wi-Fi (khách thấy sau khi đặt phòng). */
export function WifiSection({ listingId, guide }: { listingId: string; guide: ArrivalGuide }) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  return (
    <EditorSection
      title="Thông tin Wi-Fi"
      description="Khách sẽ thấy thông tin này vào ngày nhận phòng."
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="font-medium">Tên mạng Wi-Fi</span>
          <Input
            value={guide.wifiName}
            maxLength={64}
            autoComplete="off"
            onChange={(event) => updateGuide(listingId, { wifiName: event.target.value })}
            className="h-12 text-base md:text-base"
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-medium">Mật khẩu Wi-Fi</span>
          <Input
            value={guide.wifiPassword}
            maxLength={64}
            autoComplete="off"
            onChange={(event) => updateGuide(listingId, { wifiPassword: event.target.value })}
            className="h-12 text-base md:text-base"
          />
        </label>
      </div>
    </EditorSection>
  );
}
