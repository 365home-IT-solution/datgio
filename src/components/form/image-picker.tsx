"use client";

import { ImagePlus, type LucideIcon, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Chọn một ảnh từ máy (hoặc chụp trên điện thoại) kèm ảnh xem trước. Ảnh chỉ nằm trên trình duyệt
 * (object URL, tự thu hồi khi đổi ảnh / rời trang); việc tải lên đâu do component cha quyết định.
 */
export function ImagePicker({
  id,
  label,
  hint,
  icon: Icon = ImagePlus,
  file,
  onChange,
  error,
  className,
}: {
  id: string;
  label: string;
  /** Dòng hướng dẫn nhỏ dưới nhãn */
  hint?: string;
  /** Biểu tượng khi chưa có ảnh */
  icon?: LucideIcon;
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
  className?: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  const choose = (next: File | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next ? URL.createObjectURL(next) : null;
    setPreview(previewRef.current);
    onChange(next);
  };

  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-center gap-4 rounded-xl border p-4 transition-colors hover:border-foreground has-[:focus-visible]:border-foreground has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-foreground",
        error && "border-destructive",
        className,
      )}
    >
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
        {file && preview ? (
          // Ảnh xem trước từ object URL trên máy người dùng, next/image không xử lý được
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={`${label} đã chọn`} className="size-full object-cover" />
        ) : (
          <Icon aria-hidden className="size-7 text-muted-foreground" strokeWidth={1.5} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium underline underline-offset-2">
        <Upload aria-hidden className="size-4" />
        {file ? "Đổi ảnh" : "Tải lên"}
      </span>
      <input
        id={id}
        type="file"
        accept="image/*"
        aria-invalid={error ? true : undefined}
        className="sr-only"
        onChange={(event) => choose(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}
