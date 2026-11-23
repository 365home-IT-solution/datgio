"use client";

import { ImagePlus, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { imageToDataUrl } from "@/lib/image";

/** Chọn ảnh một mặt CCCD (thu nhỏ và lưu dạng data URL). */
export function IdPhotoInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const [error, setError] = useState("");

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh.");
      return;
    }
    try {
      onChange(await imageToDataUrl(file, 1400, 0.85));
      setError("");
    } catch {
      setError("Không đọc được ảnh này, vui lòng chọn ảnh khác.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="font-medium">
        {label}
      </span>
      <div className="relative flex aspect-[1.6] items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-muted/40">
        {value ? (
          <Image src={value} alt={label} fill unoptimized className="object-contain" />
        ) : (
          <ImagePlus aria-hidden className="size-10 text-muted-foreground" strokeWidth={1.25} />
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-labelledby={labelId}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="self-start rounded-full"
        onClick={() => inputRef.current?.click()}
      >
        {value ? <RefreshCw /> : <ImagePlus />}
        {value ? "Chọn ảnh khác" : "Tải ảnh lên"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
