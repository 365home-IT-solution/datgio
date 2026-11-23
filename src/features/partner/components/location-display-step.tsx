"use client";

import { AddressChip } from "@/features/partner/components/address-chip";
import { DraftLocationMap, MAP_BOX } from "@/features/partner/components/location-map-loader";
import { Switch } from "@/components/ui/switch";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";

/** Chọn cách hiển thị vị trí cho khách: chính xác hay chỉ khu vực gần đúng. */
export function LocationDisplayStep() {
  const position = useListing((state) => state.position);
  const exact = useListing((state) => state.exactLocation);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6 sm:py-10">
      <StepHeading
        title="Chọn cách hiển thị vị trí của bạn trên bản đồ cho khách"
        description="Chúng tôi chỉ chia sẻ địa chỉ của bạn sau khi khách đặt phòng. Trước đó, họ sẽ chỉ thấy vị trí gần đúng."
      />
      <div className={MAP_BOX}>
        <DraftLocationMap mode="display" position={position} exact={exact} className="size-full" />
        <AddressChip />
        <label
          htmlFor="exact-location"
          className="absolute inset-x-3 bottom-3 z-[600] flex cursor-pointer items-center gap-4 rounded-2xl bg-card px-4 py-3 shadow-lg sm:inset-x-4 sm:bottom-4"
        >
          <span className="flex flex-1 flex-col">
            <span className="font-medium">Hiển thị vị trí chính xác</span>
            <span className="text-sm text-muted-foreground">
              Cho khách thấy vị trí chính xác của chỗ ở trên bản đồ trước khi đặt phòng.
            </span>
          </span>
          <Switch
            id="exact-location"
            checked={exact}
            onCheckedChange={(checked) => update({ exactLocation: checked })}
          />
        </label>
      </div>
    </div>
  );
}
