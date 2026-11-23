import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { buildSearchUrl, DEFAULT_CRITERIA, ROOM_TYPES, type RoomType } from "../search-params";

/** Ảnh minh hoạ từng loại; loại không có ảnh thì không hiện trên thanh tab. */
const ROOM_TYPE_IMAGES: Partial<Record<RoomType, string>> = {
  homestay: "/icons/type-homestay.webp",
  mini_house: "/icons/type-mini-house.webp",
  hotel: "/icons/type-hotel.webp",
  villa: "/icons/type-villa.webp",
  tower: "/icons/type-tower.webp",
};

const TABS = ROOM_TYPES.flatMap((type) => {
  const image = ROOM_TYPE_IMAGES[type.value];
  return image
    ? [{ ...type, image, href: buildSearchUrl({ ...DEFAULT_CRITERIA, roomType: type.value }) }]
    : [];
});

/** Thanh tab loại dịch vụ trên trang chủ: bấm một loại mở trang tìm kiếm đã lọc theo loại đó. */
export function RoomTypeTabs({ className }: { className?: string }) {
  return (
    <nav aria-label="Loại chỗ ở" className={className}>
      <ul className="grid grid-cols-5 gap-1 sm:gap-4">
        {TABS.map((tab) => (
          <li key={tab.value}>
            <Link
              href={tab.href}
              className={cn(
                "group flex flex-col items-center gap-2 rounded-3xl px-1 py-3 text-center transition-colors duration-200 hover:bg-muted sm:gap-3 sm:p-4",
                "focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
              )}
            >
              <Image
                src={tab.image}
                alt=""
                width={320}
                height={320}
                sizes="(min-width: 640px) 128px, 72px"
                className="size-18 object-contain transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none sm:size-32"
              />
              <span className="text-sm font-medium sm:text-base">{tab.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
