"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { RoomActions } from "@/features/room/components/room-actions";
import { cn } from "@/lib/utils";

const photoId = (index: number) => `anh-phong-${index + 1}`;

const DARK_NAV =
  "absolute top-1/2 size-12 -translate-y-1/2 rounded-full border border-white/70 bg-transparent text-white hover:bg-white/15 hover:text-white disabled:opacity-0 [&_svg]:size-5";

/**
 * "Tham quan qua ảnh" như mẫu Airbnb: trang trắng phủ toàn màn hình trượt từ dưới lên, thanh trên
 * có nút quay lại và Chia sẻ / Lưu, tên nhóm ảnh ở cột trái (dính khi cuộn), ảnh ở cột phải theo
 * nhịp 1 ảnh rộng rồi 2 ảnh nửa. Bấm ảnh mở trình xem ảnh nền đen.
 */
export function RoomPhotoTour({
  photos,
  name,
  open,
  onOpenChange,
  startIndex,
}: {
  photos: string[];
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ảnh cần cuộn tới khi mở (ảnh người dùng bấm ở lưới) */
  startIndex: number;
}) {
  const [viewing, setViewing] = useState<number | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Content
          onOpenAutoFocus={(event) => {
            // Cuộn tới ảnh vừa bấm thay vì đặt focus vào nút đầu tiên (gây cuộn về đầu)
            event.preventDefault();
            requestAnimationFrame(() =>
              document.getElementById(photoId(startIndex))?.scrollIntoView({ block: "center" }),
            );
          }}
          className="fixed inset-0 z-50 flex flex-col bg-background text-foreground duration-300 ease-out outline-none data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom"
        >
          <DialogTitle className="sr-only">Ảnh của {name}</DialogTitle>
          <DialogDescription className="sr-only">
            Tất cả {photos.length} ảnh của {name}. Bấm một ảnh để xem cỡ lớn.
          </DialogDescription>

          <div className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-full hover:bg-muted"
              >
                <ChevronLeft aria-hidden />
                <span className="sr-only">Đóng</span>
              </Button>
            </DialogClose>
            <RoomActions name={name} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-6 lg:px-10">
              <h2 className="pt-2 text-[22px] font-medium">Tham quan qua ảnh</h2>

              <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8">
                <div>
                  <div className="lg:sticky lg:top-6">
                    <h3 className="text-[22px] font-medium">Phòng {name}</h3>
                    <p className="mt-1 text-muted-foreground">{photos.length} ảnh</p>
                  </div>
                </div>
                <ul className="grid grid-cols-2 gap-2">
                  {photos.map((src, index) => (
                    <li
                      key={src}
                      id={photoId(index)}
                      className={cn(
                        "relative aspect-[3/2] scroll-mt-6 bg-muted",
                        index % 3 === 0 && "col-span-2",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setViewing(index)}
                        aria-label={`Xem ảnh ${index + 1} cỡ lớn`}
                        className="group absolute inset-0 overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                      >
                        <Image
                          src={src}
                          alt={`${name}, ảnh ${index + 1}`}
                          fill
                          // Ảnh mẫu từ CDN đã cắt sẵn; có ảnh thật thì khai báo host và bỏ `unoptimized`
                          unoptimized
                          sizes={index % 3 === 0 ? "(min-width: 1024px) 46rem, 100vw" : "50vw"}
                          className="object-cover transition-[filter] duration-200 group-hover:brightness-90"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          <PhotoViewer photos={photos} name={name} index={viewing} onIndexChange={setViewing} />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

/** Trình xem ảnh nền đen: "Đóng" bên trái, số ảnh ở giữa, Chia sẻ / Lưu bên phải, nút trước / sau. */
function PhotoViewer({
  photos,
  name,
  index,
  onIndexChange,
}: {
  photos: string[];
  name: string;
  /** Ảnh đang xem; null = đóng */
  index: number | null;
  onIndexChange: (index: number | null) => void;
}) {
  const current = index ?? 0;
  const go = (step: number) => {
    const next = current + step;
    if (next >= 0 && next < photos.length) onIndexChange(next);
  };
  // Giữ hàm mới nhất cho phím mũi tên mà không gắn lại sự kiện mỗi lần đổi ảnh
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  return (
    <Dialog open={index !== null} onOpenChange={(open) => !open && onIndexChange(null)}>
      <DialogPortal>
        <DialogPrimitive.Content
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") goRef.current(-1);
            if (event.key === "ArrowRight") goRef.current(1);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white duration-200 outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          <DialogTitle className="sr-only">
            Ảnh {current + 1} trên {photos.length} của {name}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Dùng phím mũi tên trái / phải để chuyển ảnh.
          </DialogDescription>

          <div className="grid h-16 shrink-0 grid-cols-3 items-center px-4 sm:px-8">
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-9 w-fit gap-2 rounded-lg px-3 text-white hover:bg-white/15 hover:text-white"
              >
                <X aria-hidden />
                Đóng
              </Button>
            </DialogClose>
            <p className="text-center text-sm tabular-nums" aria-live="polite">
              {current + 1} / {photos.length}
            </p>
            <RoomActions name={name} variant="dark" className="justify-self-end" />
          </div>

          <div className="relative min-h-0 flex-1">
            {photos[current] && (
              <div className="absolute inset-x-4 inset-y-6 sm:inset-x-28 sm:inset-y-10">
                <Image
                  key={photos[current]}
                  src={photos[current]}
                  alt={`${name}, ảnh ${current + 1}`}
                  fill
                  unoptimized
                  sizes="100vw"
                  className="animate-in object-contain duration-300 fade-in-0"
                />
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Ảnh trước"
              disabled={current === 0}
              onClick={() => go(-1)}
              className={cn(DARK_NAV, "left-4 sm:left-8")}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Ảnh sau"
              disabled={current === photos.length - 1}
              onClick={() => go(1)}
              className={cn(DARK_NAV, "right-4 sm:right-8")}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
