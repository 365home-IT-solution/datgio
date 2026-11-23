import type { LucideIcon } from "lucide-react";
import Image from "next/image";

/**
 * Trạng thái trống: minh hoạ (ảnh trong `public/` hoặc biểu tượng), tiêu đề, mô tả và hành động (tuỳ
 * chọn). Có `image` thì dùng ảnh thay cho biểu tượng.
 */
export function EmptyState({
  icon: Icon,
  image,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  image?: { src: string; width: number; height: number };
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
      {image ? (
        <Image
          src={image.src}
          alt=""
          width={image.width}
          height={image.height}
          priority
          className="h-auto w-56 sm:w-64"
        />
      ) : (
        <span className="flex size-24 items-center justify-center rounded-3xl bg-muted">
          <Icon aria-hidden className="size-12 text-muted-foreground" strokeWidth={1.25} />
        </span>
      )}
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {description && <p className="max-w-sm text-muted-foreground">{description}</p>}
      {children}
    </div>
  );
}
