"use client";

import { AddressChip } from "@/features/partner/components/address-chip";
import { DraftLocationMap, MAP_BOX } from "@/features/partner/components/location-map-loader";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";

/** "Ghim đã đúng vị trí chưa?": kéo bản đồ để đặt lại ghim. */
export function PinStep() {
  const position = useListing((state) => state.position);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6 sm:py-10">
      <StepHeading
        title="Ghim đã đúng vị trí chưa?"
        description={
          position
            ? "Địa chỉ của bạn chỉ được chia sẻ với khách sau khi họ đặt phòng thành công."
            : "Chưa tìm được toạ độ cho địa chỉ này. Kéo và phóng to bản đồ để đặt ghim đúng chỗ ở."
        }
      />
      <div className={MAP_BOX}>
        <DraftLocationMap
          mode="pin"
          position={position}
          onMove={(next) => update({ position: next })}
          className="size-full"
        />
        <AddressChip />
        <p className="pointer-events-none absolute bottom-6 left-1/2 z-[600] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm font-medium whitespace-nowrap text-background shadow-lg">
          Kéo bản đồ để ghim lại vị trí
        </p>
      </div>
    </div>
  );
}
