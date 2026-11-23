"use client";

import { BedDouble } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { cn } from "@/lib/utils";

// Màn hình cảm ứng + thẻ hẹp: ẩn nút (ảnh nhỏ, nút che ảnh), người dùng vuốt để chuyển ảnh
const NAV_BUTTON =
  "size-6 border-0 bg-card/90 shadow-sm backdrop-blur hover:bg-card disabled:hidden pointer-coarse:@max-xl:hidden @xl:size-8";

/** Kiểu thẻ kết quả tìm kiếm: nút tròn trắng 32px như ảnh mẫu */
const NAV_ROUND =
  "size-8 bg-card/95 text-foreground shadow-md backdrop-blur-none hover:scale-105 hover:bg-card @xl:size-8 [&_svg]:size-4";

/**
 * Ảnh chỗ ở dạng trượt: nút trước / sau, vuốt trên điện thoại, phím mũi tên khi focus.
 * Lấp đầy khung cha (cha phải `relative` và có chiều cao). Không có ảnh → khung giữ chỗ.
 *
 * - `counter` (mặc định): số "2/10" góc dưới, trượt vòng tròn.
 * - `dots`: hàng chấm giữa đáy ảnh (chấm đang xem dài hơn), nút tròn trắng, không trượt vòng:
 *   ảnh đầu chỉ có nút sau, ảnh cuối chỉ có nút trước. Ngoại lệ được phép của quy tắc
 *   "không dùng chấm" (ui-design.md): chỉ báo vị trí ảnh trong carousel.
 */
export function ListingPhotos({
  photos,
  name,
  indicator = "counter",
  href,
  sizes = "(min-width: 640px) 15rem, 8.5rem",
  counterClassName,
  onPhotoClick,
}: {
  photos: string[];
  name: string;
  indicator?: "counter" | "dots";
  /** Bấm ảnh mở trang này (kéo để chuyển ảnh thì không mở). Bàn phím đi qua liên kết ở tên thẻ. */
  href?: string;
  /** `sizes` của ảnh, theo bề rộng khung chứa */
  sizes?: string;
  /** Đặt lại vị trí số "2/10" (kiểu `counter`) khi mép dưới ảnh bị phần khác phủ lên */
  counterClassName?: string;
  /** Bấm ảnh (không phải kéo) để mở xem ảnh lớn; nhận vị trí ảnh */
  onPhotoClick?: (index: number) => void;
}) {
  const dots = indicator === "dots";
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const update = () => setIndex(api.selectedScrollSnap());
    update();
    api.on("select", update).on("reInit", update);
    return () => {
      api.off("select", update).off("reInit", update);
    };
  }, [api]);

  if (photos.length === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/15 via-accent to-muted">
        <BedDouble aria-hidden className="size-9 text-primary/40 @xl:size-12" />
      </div>
    );
  }

  return (
    <Carousel
      setApi={setApi}
      opts={{ loop: !dots }}
      aria-label={`Ảnh của ${name}`}
      className="absolute inset-0 bg-muted [&_[data-slot=carousel-content]]:h-full"
    >
      <CarouselContent className="ml-0 h-full">
        {photos.map((src, photoIndex) => (
          <CarouselItem
            key={src}
            className="relative h-full pl-0"
            aria-label={`Ảnh ${photoIndex + 1} trên ${photos.length}`}
          >
            <Image
              src={src}
              alt={`${name}, ảnh ${photoIndex + 1}`}
              fill
              // Ảnh mẫu từ CDN đã cắt sẵn kích thước; khi có ảnh thật từ backend thì khai báo
              // host trong `images.remotePatterns` và bỏ `unoptimized` để Next.js tối ưu ảnh.
              unoptimized
              sizes={sizes}
              className="object-cover"
            />
            {href && <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0" />}
            {onPhotoClick && (
              <button
                type="button"
                aria-label={`Xem ảnh ${photoIndex + 1} cỡ lớn`}
                onClick={() => onPhotoClick(photoIndex)}
                className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
              />
            )}
          </CarouselItem>
        ))}
      </CarouselContent>

      {photos.length > 1 && (
        <>
          <CarouselPrevious
            aria-label="Ảnh trước"
            className={cn(NAV_BUTTON, dots ? cn(NAV_ROUND, "left-3") : "left-2")}
          />
          <CarouselNext
            aria-label="Ảnh sau"
            className={cn(NAV_BUTTON, dots ? cn(NAV_ROUND, "right-3") : "right-2")}
          />
          {dots ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5"
            >
              {photos.map((src, dotIndex) => (
                <span
                  key={src}
                  className={cn(
                    "h-1.5 rounded-full bg-white shadow-[0_0_2px_rgb(0_0_0/0.35)] transition-[width,opacity] duration-300",
                    dotIndex === index ? "w-4 opacity-100" : "w-1.5 opacity-60",
                  )}
                />
              ))}
            </span>
          ) : (
            <span
              aria-hidden
              className={cn(
                "absolute bottom-2 left-2 rounded-full bg-foreground/70 px-2 py-0.5 text-[11px] font-medium text-background tabular-nums @xl:text-xs",
                counterClassName,
              )}
            >
              {index + 1}/{photos.length}
            </span>
          )}
        </>
      )}
    </Carousel>
  );
}
