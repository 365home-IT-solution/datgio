"use client";

import { ArrowLeft, BedDouble, Grid3x3 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RoomActions } from "@/features/room/components/room-actions";
import { RoomPhotoTour } from "@/features/room/components/room-photo-tour";
import { ListingPhotos } from "@/features/search/components/listing-photos";
import { cn } from "@/lib/utils";

/**
 * Ô ảnh trong lưới máy tính theo số ảnh đang hiện (tối đa 5): ảnh đầu chiếm nửa trái, các ảnh sau
 * chia nửa phải. Lưới 4 cột × 2 dòng.
 */
const TILE_LAYOUT: Record<number, string[]> = {
  1: ["col-span-4 row-span-2"],
  2: ["col-span-2 row-span-2", "col-span-2 row-span-2"],
  3: ["col-span-2 row-span-2", "col-span-2", "col-span-2"],
  4: ["col-span-2 row-span-2", "col-span-2", "", ""],
  5: ["col-span-2 row-span-2", "", "", "", ""],
};

/**
 * Ảnh phòng. Máy tính: lưới 1 ảnh lớn + 4 ảnh nhỏ (tỉ lệ khung như mẫu). Điện thoại: ảnh trượt rộng
 * hết màn hình, nút quay lại / chia sẻ / lưu nằm trên ảnh. Bấm ảnh hoặc "Hiển thị tất cả ảnh" mở
 * trang "Tham quan qua ảnh" tại đúng ảnh đó.
 */
export function RoomGallery({
  photos,
  name,
  backHref,
}: {
  photos: string[];
  name: string;
  /** Nút quay lại trên điện thoại */
  backHref: string;
}) {
  const [tour, setTour] = useState<{ open: boolean; start: number }>({ open: false, start: 0 });
  const openTour = (start: number) => setTour({ open: true, start });
  const shown = photos.slice(0, 5);
  const layout = TILE_LAYOUT[shown.length] ?? [];

  return (
    <>
      {/* Điện thoại / máy tính bảng */}
      <div className="relative -mx-4 aspect-[4/3] max-h-[60dvh] w-[calc(100%+2rem)] sm:-mx-6 sm:w-[calc(100%+3rem)] lg:hidden">
        {/* Khối thông tin bo góc phủ 24px mép dưới ảnh → số đếm ảnh đặt cao hơn, bên phải */}
        <ListingPhotos
          photos={photos}
          name={name}
          sizes="100vw"
          counterClassName="bottom-9 left-auto right-4 px-2.5 text-xs"
          onPhotoClick={openTour}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-4 [&>*]:pointer-events-auto">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-9 rounded-full bg-card/95 shadow-sm hover:bg-card"
          >
            <Link href={backHref} aria-label="Quay lại">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
          <RoomActions name={name} variant="overlay" />
        </div>
      </div>

      {/* Máy tính */}
      <div className="relative hidden aspect-[2.35] max-h-[560px] w-full grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl lg:grid">
        {shown.length === 0 ? (
          <div className="col-span-4 row-span-2 flex items-center justify-center bg-gradient-to-br from-primary/15 via-accent to-muted">
            <BedDouble aria-hidden className="size-14 text-primary/40" />
          </div>
        ) : (
          shown.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => openTour(index)}
              aria-label={`Xem ảnh ${index + 1} của ${name}`}
              className={cn(
                "group relative overflow-hidden bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
                layout[index],
              )}
            >
              <Image
                src={src}
                alt=""
                fill
                // Ảnh mẫu từ CDN đã cắt sẵn; có ảnh thật thì khai báo host và bỏ `unoptimized`
                unoptimized
                priority={index === 0}
                sizes={index === 0 ? "50vw" : "25vw"}
                className="object-cover transition-[filter] duration-200 group-hover:brightness-90"
              />
            </button>
          ))
        )}
        {photos.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => openTour(0)}
            className="absolute right-6 bottom-6 h-8 gap-2 rounded-lg border-foreground bg-card px-3.5 text-sm font-medium shadow-none hover:bg-muted"
          >
            <Grid3x3 aria-hidden />
            Hiển thị tất cả ảnh
          </Button>
        )}
      </div>

      <RoomPhotoTour
        photos={photos}
        name={name}
        open={tour.open}
        onOpenChange={(open) => setTour((prev) => ({ ...prev, open }))}
        startIndex={tour.start}
      />
    </>
  );
}
