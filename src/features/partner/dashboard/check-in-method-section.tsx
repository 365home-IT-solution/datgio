"use client";

import { DoorOpen, Hotel, KeyRound, LockKeyhole, UserRound, type LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CountedTextarea } from "@/features/partner/components/counted-textarea";
import { CHOICE_CARD } from "@/features/partner/components/step-heading";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import {
  CHECK_IN_METHODS,
  type ArrivalGuide,
  type CheckInMethodId,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

const ICONS: Record<CheckInMethodId, LucideIcon> = {
  "smart-lock": LockKeyhole,
  keypad: KeyRound,
  lockbox: DoorOpen,
  host: UserRound,
  "front-desk": Hotel,
};

/** Phương thức nhận phòng + ghi chú chi tiết (mã cửa, nơi để chìa khoá...). */
export function CheckInMethodSection({
  listingId,
  guide,
}: {
  listingId: string;
  guide: ArrivalGuide;
}) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  return (
    <EditorSection
      title="Phương thức nhận phòng"
      description="Khách sẽ thấy hướng dẫn này sau khi đặt phòng."
    >
      <ToggleGroup
        type="single"
        spacing={3}
        value={guide.checkInMethod ?? ""}
        onValueChange={(value) =>
          value && updateGuide(listingId, { checkInMethod: value as CheckInMethodId })
        }
        aria-label="Phương thức nhận phòng"
        className="grid w-full grid-cols-1 items-stretch sm:grid-cols-2"
      >
        {CHECK_IN_METHODS.map((method) => {
          const Icon = ICONS[method.id];
          return (
            <ToggleGroupItem key={method.id} value={method.id} className={CHOICE_CARD}>
              <Icon aria-hidden strokeWidth={1.5} />
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-medium">{method.label}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {method.description}
                </span>
              </span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <div className="flex flex-col gap-2">
        <h2 className="font-medium">Hướng dẫn chi tiết</h2>
        <CountedTextarea
          label="Hướng dẫn nhận phòng chi tiết"
          value={guide.checkInNote}
          max={1000}
          onChange={(checkInNote) => updateGuide(listingId, { checkInNote })}
          className="min-h-36 text-base md:text-base"
        />
      </div>
    </EditorSection>
  );
}
