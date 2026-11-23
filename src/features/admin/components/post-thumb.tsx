import { FileText } from "lucide-react";
import Image from "next/image";
import type { FeaturedImage } from "@/services/wordpress/format";
import { cn } from "@/lib/utils";

/** Ảnh thu nhỏ vuông bo góc của bài (không có ảnh thì ô xám có biểu tượng). */
export function PostThumb({
  image,
  size = 64,
  className,
}: {
  image: FeaturedImage | null;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("relative block shrink-0 overflow-hidden rounded-xl bg-muted", className)}
      style={{ width: size, height: size }}
    >
      {image ? (
        <Image
          src={image.src}
          alt=""
          fill
          sizes={`${size}px`}
          className="object-cover"
          loading="lazy"
        />
      ) : (
        <FileText aria-hidden className="absolute inset-0 m-auto size-1/3 text-muted-foreground" />
      )}
    </span>
  );
}
