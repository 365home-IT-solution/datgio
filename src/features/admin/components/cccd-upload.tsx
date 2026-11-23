"use client";

import { IdCard, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Ô tải một mặt CCCD: chọn ảnh thì tải ngay lên (lưu riêng tư ở backend) và hiện ảnh xem trước từ chính
 * file vừa chọn. `value` là đường dẫn backend trả về, rỗng khi chưa có ảnh.
 */
export function CccdUpload({
  label,
  required,
  value,
  onChange,
}: {
  label: string;
  required?: boolean;
  value: string | null;
  onChange: (path: string | null) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Giải phóng URL tạm của ảnh xem trước khi đổi ảnh hoặc rời trang
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  // Form được xoá (Tạo & tạo thêm) thì value về null: ảnh xem trước cũ không hiện nữa
  const shownPreview = value ? preview : null;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    if (file.size > MAX_BYTES) return setError("Ảnh quá lớn, tối đa 8 MB.");
    setError("");
    setBusy(true);
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await fetch("/api/admin/cccd", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as {
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.path) {
        setError(data?.message ?? "Không tải được ảnh. Vui lòng thử lại.");
        return;
      }
      setPreview(URL.createObjectURL(file));
      onChange(data.path);
    } catch {
      setError("Không tải được ảnh. Vui lòng thử lại.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm font-medium">
        {label}
        {required && " *"}
      </span>
      <div
        className={cn(
          "relative flex h-40 items-center justify-center overflow-hidden rounded-2xl border border-dashed bg-muted/50",
          value && "border-solid",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh xem trước từ blob URL, không qua trình tối ưu ảnh */}
        {shownPreview && <img src={shownPreview} alt={label} className="size-full object-cover" />}
        {!preview && value && <span className="text-sm text-muted-foreground">Đã tải ảnh lên</span>}
        {!value && !busy && (
          <button
            type="button"
            aria-labelledby={id}
            onClick={() => input.current?.click()}
            className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground"
          >
            <IdCard aria-hidden className="size-7" strokeWidth={1.5} />
            <span className="text-sm">Chọn ảnh</span>
          </button>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
            <LoaderCircle aria-label="Đang tải ảnh" className="size-6 animate-spin" />
          </span>
        )}
        {value && !busy && (
          <button
            type="button"
            aria-label={`Bỏ ${label.toLowerCase()}`}
            onClick={() => {
              setPreview(null);
              onChange(null);
            }}
            className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-background shadow-sm hover:bg-muted"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
