import Image from "next/image";
import { cn } from "@/lib/utils";

/** Màu hợp lệ của `rooms.thumbnail_color` (#rgb / #rrggbb), tránh chèn CSS lạ */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Hai chữ cái đầu của tên phòng: "Phòng Đôi Hướng Sông" → "PĐ" */
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

/**
 * Ảnh đại diện vuông bo góc của phòng: ảnh bìa (bản 400px) nếu có; chưa có ảnh thì ô màu
 * `thumbnail_color` (không có thì màu thương hiệu nhạt) kèm chữ cái đầu của tên.
 */
export function RoomThumb({
  name,
  color,
  imageUrl,
  size = 64,
  className,
}: {
  name: string;
  color: string | null;
  imageUrl?: string | null;
  size?: number;
  className?: string;
}) {
  if (imageUrl) {
    return (
      <span
        className={cn("relative block shrink-0 overflow-hidden rounded-xl bg-muted", className)}
        style={{ width: size, height: size }}
      >
        {/* Ảnh đã là WebP 400px do worker tạo, không cần tối ưu lại */}
        <Image
          src={imageUrl}
          alt=""
          fill
          unoptimized
          sizes={`${size}px`}
          className="object-cover"
        />
      </span>
    );
  }
  const custom = color && HEX.test(color) ? color : null;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl font-semibold",
        custom ? "text-white" : "bg-primary/10 text-primary",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.3,
        ...(custom && { backgroundColor: custom }),
      }}
    >
      {initials(name)}
    </span>
  );
}
