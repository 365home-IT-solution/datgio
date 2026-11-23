"use client";

import { Ellipsis, ImagePlus } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { MIN_PHOTOS } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

const MAX_SIZE_MB = 15;

/**
 * Tải ảnh chỗ ở (tối thiểu 5). Ảnh đầu tiên là ảnh bìa; menu "..." trên mỗi ảnh để đặt làm ảnh bìa
 * hoặc xoá. Chưa tải lên máy chủ: ảnh được thu nhỏ và lưu trong trình duyệt.
 */
export function PhotosStep() {
  const photos = useListing((state) => state.photos);
  const addPhotos = useListing((state) => state.addPhotos);
  const removePhoto = useListing((state) => state.removePhoto);
  const makeCover = useListing((state) => state.makeCover);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState(0);

  const add = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    const accepted = list.filter(
      (file) => file.type.startsWith("image/") && file.size <= MAX_SIZE_MB * 1024 * 1024,
    );
    setRejected(list.length - accepted.length);
    if (accepted.length) void addPhotos(accepted);
  };

  const missing = Math.max(MIN_PHOTOS - photos.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-6 sm:py-10">
      <div className="flex items-start justify-between gap-4">
        <StepHeading
          title={photos.length ? "Ảnh của chỗ ở" : "Bổ sung một số bức ảnh chụp chỗ ở của bạn"}
          description={
            missing > 0
              ? `Bạn cần ít nhất ${MIN_PHOTOS} bức ảnh để bắt đầu (còn thiếu ${missing}). Về sau, bạn vẫn có thể đăng thêm hoặc thay đổi ảnh.`
              : "Ảnh đầu tiên là ảnh bìa. Dùng menu trên mỗi ảnh để đổi ảnh bìa hoặc xoá."
          }
        />
        {photos.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            className="shrink-0 rounded-full"
            onClick={() => inputRef.current?.click()}
            aria-label="Thêm ảnh"
          >
            <ImagePlus />
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />

      {rejected > 0 && (
        <p role="alert" className="text-sm text-destructive">
          Bỏ qua {rejected} tệp không phải ảnh hoặc lớn hơn {MAX_SIZE_MB} MB.
        </p>
      )}

      {photos.length === 0 ? (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            add(event.dataTransfer.files);
          }}
          className={cn(
            "flex min-h-80 flex-col items-center justify-center gap-5 rounded-3xl border-2 border-dashed bg-muted/50 p-8 text-center transition-colors",
            dragging && "border-primary bg-primary/5",
          )}
        >
          <Image
            src="/icons/polaroid.webp"
            alt=""
            width={96}
            height={96}
            className="size-24 object-contain"
          />
          <p className="text-muted-foreground">Kéo thả ảnh vào đây, hoặc</p>
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={() => inputRef.current?.click()}
          >
            Thêm ảnh
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className={cn(
                "relative overflow-hidden rounded-2xl bg-muted",
                index === 0 ? "col-span-2 aspect-[3/2]" : "aspect-square sm:aspect-[4/3]",
              )}
            >
              <Image
                src={photo.url}
                alt={index === 0 ? `Ảnh bìa: ${photo.name}` : photo.name}
                fill
                unoptimized
                sizes="(min-width: 768px) 768px, 100vw"
                className="object-cover"
              />
              {index === 0 && (
                <Badge className="absolute top-3 left-3 bg-card text-card-foreground shadow">
                  Ảnh bìa
                </Badge>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="absolute top-3 right-3 rounded-full bg-card/90 shadow"
                    aria-label={`Tuỳ chọn cho ảnh ${index + 1}`}
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {index > 0 && (
                    <DropdownMenuItem onSelect={() => makeCover(photo.id)}>
                      Đặt làm ảnh bìa
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem variant="destructive" onSelect={() => removePhoto(photo.id)}>
                    Xoá ảnh
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
          <li className="aspect-square sm:aspect-[4/3]">
            <Button
              type="button"
              variant="outline"
              onClick={() => inputRef.current?.click()}
              className="size-full flex-col gap-2 rounded-2xl border-2 border-dashed"
            >
              <ImagePlus className="size-6" />
              Thêm ảnh
            </Button>
          </li>
        </ul>
      )}
    </div>
  );
}
