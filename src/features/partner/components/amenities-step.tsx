"use client";

import Image from "next/image";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { AMENITY_GROUPS, type AmenityId } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

/** Ảnh minh hoạ của từng tiện nghi trong `public/icons/amenities/` */
const VISUALS: Record<AmenityId, string> = {
  heating: "/icons/amenities/heating.webp",
  washer: "/icons/amenities/washer.webp",
  dryer: "/icons/amenities/dryer.webp",
  kitchen: "/icons/amenities/kitchen.webp",
  "hot-water": "/icons/amenities/hot-water.webp",
  tv: "/icons/amenities/tv.webp",
  essentials: "/icons/amenities/essentials.webp",
  fridge: "/icons/amenities/fridge.webp",
  wifi: "/icons/amenities/wifi.webp",
  "air-conditioning": "/icons/amenities/air-conditioning.webp",
  iron: "/icons/amenities/iron.webp",
  shampoo: "/icons/amenities/shampoo.webp",
  "coffee-maker": "/icons/amenities/coffee-maker.webp",
  kettle: "/icons/amenities/kettle.webp",
  "hair-dryer": "/icons/amenities/hair-dryer.webp",
  hangers: "/icons/amenities/hangers.webp",
  cookware: "/icons/amenities/cookware.webp",
  pool: "/icons/amenities/pool.webp",
  bathtub: "/icons/amenities/bathtub.webp",
  parking: "/icons/amenities/parking.webp",
  workspace: "/icons/amenities/workspace.webp",
  gym: "/icons/amenities/gym.webp",
  "ev-charger": "/icons/amenities/ev-charger.webp",
  balcony: "/icons/amenities/balcony.webp",
  projector: "/icons/amenities/projector.webp",
  bbq: "/icons/amenities/bbq.webp",
  "beach-access": "/icons/amenities/beach-access.webp",
  waterfront: "/icons/amenities/waterfront.webp",
  "single-bed": "/icons/amenities/single-bed.webp",
  "double-bed": "/icons/amenities/double-bed.webp",
  toilet: "/icons/amenities/toilet.webp",
  mirror: "/icons/amenities/mirror.webp",
  sofa: "/icons/amenities/sofa.webp",
  "love-seat": "/icons/amenities/love-seat.webp",
  netflix: "/icons/amenities/netflix.webp",
  "punching-bag": "/icons/amenities/punching-bag.webp",
  foosball: "/icons/amenities/foosball.webp",
  darts: "/icons/amenities/darts.webp",
  "motorbike-rental": "/icons/amenities/motorbike-rental.webp",
  "instant-noodles": "/icons/amenities/instant-noodles.webp",
  "soft-drink": "/icons/amenities/soft-drink.webp",
  "bottled-water": "/icons/amenities/bottled-water.webp",
  snacks: "/icons/amenities/snacks.webp",
};

/** Thẻ tiện nghi: ảnh góc trên, tên ở dưới; viền 1px, dày 2px khi chọn (không xê dịch bố cục). */
const AMENITY_CARD = cn(
  "h-auto min-h-28 w-full flex-col items-start justify-between gap-3 rounded-lg border border-border bg-card p-4 text-left whitespace-normal",
  "transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:border-foreground/40 hover:bg-card motion-reduce:transition-none",
  "data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:shadow-[inset_0_0_0_1px_var(--foreground)]",
);

/** Chọn các tiện nghi chỗ ở có (chọn nhiều, mỗi nhóm một lưới 3 cột như Airbnb). */
export function AmenitiesStep() {
  const amenities = useListing((state) => state.amenities);
  const update = useListing((state) => state.update);

  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-10 py-6 sm:py-12">
      <StepHeading
        title="Cho khách biết chỗ ở của bạn có những tiện nghi nào"
        description="Bạn có thể bổ sung thêm tiện nghi sau khi đăng."
      />
      {AMENITY_GROUPS.map((group) => {
        const ids: readonly string[] = group.items.map((item) => item.id);
        return (
          <section key={group.title} className="flex flex-col gap-4">
            <h2 className="text-base font-medium">{group.title}</h2>
            <ToggleGroup
              type="multiple"
              spacing={4}
              // Mỗi nhóm chỉ quản phần của mình, giữ nguyên lựa chọn ở các nhóm khác
              value={amenities.filter((id) => ids.includes(id))}
              onValueChange={(selected) =>
                update({
                  amenities: [
                    ...amenities.filter((id) => !ids.includes(id)),
                    ...(selected as AmenityId[]),
                  ],
                })
              }
              aria-label={group.title}
              className="grid w-full grid-cols-2 items-stretch sm:grid-cols-3"
            >
              {group.items.map((item) => {
                const image = VISUALS[item.id];
                return (
                  <ToggleGroupItem key={item.id} value={item.id} className={AMENITY_CARD}>
                    <Image
                      src={image}
                      alt=""
                      width={48}
                      height={48}
                      className="size-12 object-contain"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{item.label}</span>
                      {"hint" in item && (
                        <span className="text-xs font-normal text-muted-foreground">
                          {item.hint}
                        </span>
                      )}
                    </span>
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </section>
        );
      })}
    </div>
  );
}
