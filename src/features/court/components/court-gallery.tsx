"use client";

import { Images } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { PublicCourtDetail } from "@/services/backend/catalog";

type Photo = PublicCourtDetail["photos"][number];

/** Ô của lưới máy tính theo số ảnh hiện (1 đến 5): ảnh đầu luôn là ảnh lớn bên trái */
const TILES: Record<number, string[]> = {
  1: ["col-span-4 row-span-2"],
  2: ["col-span-2 row-span-2", "col-span-2 row-span-2"],
  3: ["col-span-2 row-span-2", "col-span-2", "col-span-2"],
  4: ["col-span-2 row-span-2", "col-span-2", "col-span-1", "col-span-1"],
  5: ["col-span-2 row-span-2", "col-span-1", "col-span-1", "col-span-1", "col-span-1"],
};

// Hiện khi còn ảnh để trượt; màn hình cảm ứng thì ẩn, người dùng vuốt
const NAV_BUTTON =
  "size-9 border-0 bg-card/90 shadow-md backdrop-blur hover:bg-card disabled:hidden pointer-coarse:hidden";

/**
 * Ảnh của sân. Điện thoại: vuốt xem mọi ảnh, có số thứ tự. Máy tính: lưới tối đa 5 ảnh xếp theo số ảnh thật (không để ô
 * trống) và nút "Xem tất cả ảnh" mở toàn bộ ảnh; bấm vào ảnh nào cũng mở danh sách ảnh.
 */
export function CourtGallery({ photos, name }: { photos: Photo[]; name: string }) {
  const [open, setOpen] = useState(false);
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const sync = () => setIndex(api.selectedScrollSnap());
    sync();
    api.on("select", sync);
    return () => {
      api.off("select", sync);
    };
  }, [api]);

  if (photos.length === 0) return null;
  const shown = photos.slice(0, 5);
  const tiles = TILES[shown.length] ?? TILES[5]!;
  const alt = (photo: Photo, position: number) =>
    photo.altText ?? `Ảnh ${position + 1} của ${name}`;

  return (
    <div className="mt-6">
      <Carousel setApi={setApi} aria-label={`Ảnh ${name}`} className="relative sm:hidden">
        <CarouselContent className="-ml-2">
          {photos.map((photo, position) => (
            <CarouselItem key={photo.id} className="pl-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
                {(photo.urls.large ?? photo.urls.medium) && (
                  <Image
                    src={(photo.urls.large ?? photo.urls.medium)!}
                    alt={alt(photo, position)}
                    fill
                    unoptimized
                    priority={position === 0}
                    sizes="100vw"
                    className="object-cover"
                  />
                )}
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        {photos.length > 1 && (
          <>
            <CarouselPrevious aria-label="Ảnh trước" className={cn(NAV_BUTTON, "left-3")} />
            <CarouselNext aria-label="Ảnh sau" className={cn(NAV_BUTTON, "right-3")} />
            <span
              aria-live="polite"
              className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white tabular-nums"
            >
              {index + 1}/{photos.length}
            </span>
          </>
        )}
      </Carousel>

      <div className="relative hidden h-[min(28rem,45vw)] grid-cols-4 grid-rows-2 gap-2 sm:grid">
        {shown.map((photo, position) => {
          const src = position === 0 ? photo.urls.large : (photo.urls.medium ?? photo.urls.large);
          return (
            <Button
              key={photo.id}
              type="button"
              variant="ghost"
              onClick={() => setOpen(true)}
              aria-label={`Xem ảnh ${position + 1} của ${name}`}
              className={cn(
                "relative h-auto overflow-hidden rounded-2xl bg-muted p-0 hover:bg-muted",
                tiles[position],
              )}
            >
              {src && (
                <Image
                  src={src}
                  alt={alt(photo, position)}
                  fill
                  unoptimized
                  priority={position === 0}
                  sizes={position === 0 ? "50vw" : "25vw"}
                  className="object-cover transition-transform duration-300 hover:scale-[1.02]"
                />
              )}
            </Button>
          );
        })}
        {photos.length > 1 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(true)}
            className="absolute right-3 bottom-3 rounded-full bg-card/95 shadow-md backdrop-blur"
          >
            <Images aria-hidden />
            Xem tất cả {photos.length} ảnh
          </Button>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>{photos.length} ảnh</DialogDescription>
          </DialogHeader>
          <ul className="grid gap-3 md:grid-cols-2">
            {photos.map((photo, position) => {
              const src = photo.urls.large ?? photo.urls.medium;
              return (
                <li
                  key={photo.id}
                  className={cn(
                    "relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted",
                    position === 0 && "md:col-span-2 md:aspect-[16/9]",
                  )}
                >
                  {src && (
                    <Image
                      src={src}
                      alt={alt(photo, position)}
                      fill
                      unoptimized
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="object-cover"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
