import { House } from "lucide-react";
import Image from "next/image";
import type { Listing } from "@/features/partner/partner-data";
import { cn } from "@/lib/utils";

/** Ảnh bìa nhỏ của bài đăng (ảnh lưu dạng data URL nên không qua bộ tối ưu ảnh). */
export function ListingThumb({ listing, className }: { listing: Listing; className?: string }) {
  const cover = listing.photos[0];
  return (
    <span
      className={cn(
        "relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted",
        className,
      )}
    >
      {cover ? (
        <Image src={cover.url} alt="" fill unoptimized sizes="96px" className="object-cover" />
      ) : (
        <House aria-hidden className="size-6 text-muted-foreground" />
      )}
    </span>
  );
}
