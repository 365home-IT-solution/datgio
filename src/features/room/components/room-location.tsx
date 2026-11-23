"use client";

import { ExternalLink } from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";

// Leaflet cần `window` → chỉ tải trên trình duyệt
const RoomMap = dynamic(
  () => import("@/features/room/components/room-map").then((module) => module.RoomMap),
  { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted" /> },
);

/** Nơi bạn sẽ đến: khu vực, bản đồ và liên kết mở Google Maps. */
export function RoomLocation({
  area,
  name,
  position,
}: {
  area: string;
  name: string;
  position: [number, number];
}) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${position.join(",")}`;
  return (
    <div>
      <p>{area}</p>
      <div className="mt-6 h-[320px] overflow-hidden rounded-3xl sm:h-[420px]">
        <RoomMap position={position} label={name} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Địa chỉ chính xác và hướng dẫn tự nhận phòng được gửi sau khi đặt phòng.
        </p>
        <Button asChild variant="outline" className="h-10 gap-2 rounded-lg">
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
            Xem trên Google Maps
            <ExternalLink aria-hidden />
          </a>
        </Button>
      </div>
    </div>
  );
}
