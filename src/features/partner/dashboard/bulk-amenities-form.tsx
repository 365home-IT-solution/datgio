"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AMENITY_GROUPS, type AmenityId } from "@/features/partner/listing-draft";
import type { Listing } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Sửa tiện nghi cho nhiều bài đăng: mở đầu bằng các tiện nghi mọi bài đều có; lưu thì áp cho tất cả. */
export function BulkAmenitiesForm({
  listings,
  onSaved,
}: {
  listings: Listing[];
  onSaved: () => void;
}) {
  const updateListing = usePartnerStore((state) => state.updateListing);
  const [amenities, setAmenities] = useState<AmenityId[]>(() =>
    (listings[0]?.amenities ?? []).filter((id) =>
      listings.every((listing) => listing.amenities.includes(id)),
    ),
  );

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        Danh sách tiện nghi của {listings.length} bài đăng sẽ được thay bằng các lựa chọn dưới đây.
      </p>
      {AMENITY_GROUPS.map((group) => {
        const ids: readonly string[] = group.items.map((item) => item.id);
        return (
          <section key={group.title} className="flex flex-col gap-2">
            <h3 className="font-medium">{group.title}</h3>
            <ToggleGroup
              type="multiple"
              spacing={2}
              value={amenities.filter((id) => ids.includes(id))}
              onValueChange={(selected) =>
                setAmenities([
                  ...amenities.filter((id) => !ids.includes(id)),
                  ...(selected as AmenityId[]),
                ])
              }
              aria-label={group.title}
              className="flex w-full flex-wrap justify-start"
            >
              {group.items.map((item) => (
                <ToggleGroupItem
                  key={item.id}
                  value={item.id}
                  className="h-10 rounded-full border-2 border-border bg-card px-4 text-sm hover:border-foreground/40 hover:bg-card data-[state=on]:border-foreground data-[state=on]:bg-muted"
                >
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>
        );
      })}
      <Button
        type="button"
        className="h-12 rounded-xl text-base"
        onClick={() => {
          listings.forEach((listing) => updateListing(listing.id, { amenities }));
          onSaved();
        }}
      >
        Lưu cho {listings.length} bài đăng
      </Button>
    </div>
  );
}
