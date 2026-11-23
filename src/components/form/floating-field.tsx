"use client";

import { cn } from "@/lib/utils";

/**
 * Khung viền gộp nhiều `FloatingField` thành một khối bo góc (kiểu Airbnb): ô đầu bo hai góc trên,
 * ô cuối bo hai góc dưới, giữa các ô có đường kẻ.
 */
export function FieldGroup({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border [&>*+*]:border-t [&>*:first-child]:rounded-t-xl [&>*:last-child]:rounded-b-xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Ô nhập nhãn nổi: nhãn nằm giữa ô khi trống, thu nhỏ lên góc trên khi focus hoặc đã có chữ.
 * Không tự vẽ viền ngoài: đặt trong `FieldGroup` (một hay nhiều ô). Ô đang focus có viền đậm riêng,
 * ô lỗi tô nền đỏ nhạt; nội dung lỗi hiện bằng `FieldErrors` bên dưới khung.
 */
export function FloatingField({
  id,
  label,
  value,
  onChange,
  error,
  className,
  ...props
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Có lỗi thì tô đỏ ô (nội dung lỗi do `FieldErrors` hiện) */
  error?: string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "id" | "value" | "onChange" | "className">) {
  return (
    <div
      className={cn(
        "relative h-14 focus-within:z-10 focus-within:ring-2 focus-within:ring-foreground",
        error && "bg-destructive/5 ring-1 ring-destructive",
        className,
      )}
    >
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // Placeholder rỗng để dùng :placeholder-shown nhận biết ô trống (nhãn nằm giữa)
        placeholder=" "
        aria-invalid={error ? true : undefined}
        className="peer size-full rounded-[inherit] bg-transparent px-3 pt-6 pb-1.5 text-base outline-none"
        {...props}
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base text-muted-foreground transition-all duration-150 peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-xs peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-xs"
      >
        {label}
      </label>
    </div>
  );
}
