"use client";

import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteModal } from "@/components/site/site-modal";
import type { RoomDetail } from "@/features/room/room-detail";

/** Số ý hiện sẵn trên trang, phần còn lại xem trong cửa sổ "Hiển thị thêm" */
const PREVIEW_COUNT = 3;

function Body({ room, full }: { room: RoomDetail; full: boolean }) {
  const highlights = full ? room.highlights : room.highlights.slice(0, PREVIEW_COUNT);
  return (
    <div className="space-y-4 leading-relaxed">
      <p className="font-medium">{room.tagline}</p>
      <ul className="space-y-1.5">
        {highlights.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden className="text-muted-foreground">
              –
            </span>
            {line}
          </li>
        ))}
      </ul>
      {full && <p>{room.closing}</p>}
    </div>
  );
}

/** Phần giới thiệu phòng: hiện vài ý đầu, "Hiển thị thêm" mở cửa sổ đọc đầy đủ. */
export function RoomDescription({ room }: { room: RoomDetail }) {
  return (
    <div>
      <Body room={room} full={false} />
      <SiteModal
        title="Giới thiệu về phòng này"
        description={`Mô tả đầy đủ phòng ${room.name}.`}
        trigger={
          <Button
            type="button"
            variant="secondary"
            className="mt-6 h-10 gap-1 rounded-lg px-4 font-medium"
          >
            Hiển thị thêm
            <ChevronRight aria-hidden />
          </Button>
        }
      >
        <Body room={room} full />
      </SiteModal>
    </div>
  );
}
