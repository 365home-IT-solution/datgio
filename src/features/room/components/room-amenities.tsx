"use client";

import {
  AirVent,
  Armchair,
  Bath,
  Camera,
  Car,
  Coffee,
  CookingPot,
  Fence,
  Gamepad2,
  type LucideIcon,
  PawPrint,
  Projector,
  Refrigerator,
  ScanFace,
  Search,
  Shirt,
  Sofa,
  Toilet,
  Tv,
  WashingMachine,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SiteModal } from "@/components/site/site-modal";
import { AMENITY_GROUPS, ROOM_AMENITIES, type RoomAmenityId } from "@/features/room/room-detail";
import { cn } from "@/lib/utils";

const ICONS: Record<RoomAmenityId, LucideIcon> = {
  projector: Projector,
  netflix: Tv,
  wifi: Wifi,
  loveseat: Armchair,
  sofa: Sofa,
  mirror: ScanFace,
  kettle: Coffee,
  toilet: Toilet,
  aircon: AirVent,
  fridge: Refrigerator,
  tripod: Camera,
  rack: Shirt,
  games: Gamepad2,
  bathtub: Bath,
  balcony: Fence,
  kitchen: CookingPot,
  washer: WashingMachine,
  parking: Car,
  pets: PawPrint,
};

/** Số tiện nghi hiện sẵn trên trang (2 cột × 5 dòng như mẫu) */
const PREVIEW_COUNT = 10;

/** Chữ thường, bỏ dấu tiếng Việt để tìm "may lanh" vẫn ra "Máy lạnh" */
const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();

function Amenity({ id, className }: { id: RoomAmenityId; className?: string }) {
  const Icon = ICONS[id];
  return (
    <li className={cn("flex items-center gap-4", className)}>
      <Icon aria-hidden className="size-6 shrink-0" strokeWidth={1.5} />
      {ROOM_AMENITIES[id]}
    </li>
  );
}

/** Danh sách đầy đủ trong cửa sổ: ô tìm kiếm, tiện nghi chia nhóm, mỗi dòng có đường kẻ dưới. */
function AllAmenities({ amenities }: { amenities: RoomAmenityId[] }) {
  const [query, setQuery] = useState("");
  const needle = fold(query);
  const groups = AMENITY_GROUPS.map((group) => ({
    title: group.title,
    ids: group.ids.filter(
      (id) => amenities.includes(id) && (!needle || fold(ROOM_AMENITIES[id]).includes(needle)),
    ),
  })).filter((group) => group.ids.length > 0);

  return (
    <div>
      <label className="flex h-12 items-center gap-3 rounded-full border px-4 focus-within:border-foreground focus-within:ring-1 focus-within:ring-foreground">
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="sr-only">Tìm kiếm tiện nghi</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm kiếm tiện nghi"
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>

      {groups.length === 0 ? (
        <p className="mt-8 text-muted-foreground">Không tìm thấy tiện nghi “{query}”.</p>
      ) : (
        groups.map((group) => (
          <section key={group.title} className="mt-8 first-of-type:mt-6">
            <h3 className="text-lg font-medium">{group.title}</h3>
            <ul>
              {group.ids.map((id) => (
                <Amenity key={id} id={id} className="border-b py-6" />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/** Tiện nghi phòng: lưới 2 cột, "Hiển thị tất cả" mở cửa sổ đầy đủ như mẫu. */
export function RoomAmenities({ amenities }: { amenities: RoomAmenityId[] }) {
  return (
    <div>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {amenities.slice(0, PREVIEW_COUNT).map((id) => (
          <Amenity key={id} id={id} className="py-2" />
        ))}
      </ul>
      {amenities.length > PREVIEW_COUNT && (
        <SiteModal
          title="Phòng này có những gì cho bạn"
          description="Tất cả tiện nghi có trong phòng, chia theo nhóm."
          closeSide="right"
          tall
          trigger={
            <Button
              type="button"
              variant="secondary"
              className="mt-6 h-11 rounded-lg px-5 font-medium"
            >
              Hiển thị tất cả {amenities.length} tiện nghi
            </Button>
          }
        >
          <AllAmenities amenities={amenities} />
        </SiteModal>
      )}
    </div>
  );
}
