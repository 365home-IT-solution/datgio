"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { ListingTile, type ListingTileProps } from "@/features/search/components/listing-tile";
import type { Listing } from "@/features/search/listing";
import { useSearchStore } from "@/features/search/search-store";

// Nút trước / sau nằm trên hàng tiêu đề; màn hình cảm ứng thì ẩn, người dùng vuốt
const NAV_BUTTON = "static size-8 translate-none pointer-coarse:hidden disabled:opacity-40";

const TITLE = "text-xl font-semibold sm:text-2xl";

/**
 * Hàng thẻ chỗ ở trượt ngang có tiêu đề. Giá theo hình thức đặt đang chọn trên header; theo giờ thì
 * bỏ chỗ ở không nhận đặt theo giờ. Không còn chỗ ở nào thì ẩn cả hàng.
 */
export function ListingRow({
  title,
  href,
  listings,
  tiles,
  note,
  aside,
  className,
}: {
  /** Chữ hoặc nội dung tiêu đề (vd ảnh có `alt`) */
  title: ReactNode;
  /** Trang xem tất cả, vd trang tìm kiếm của khu vực; có thì tiêu đề thành liên kết */
  href?: string;
  listings: Listing[];
  /** Nhãn riêng cho từng thẻ, theo `listing.id` */
  tiles?: Record<string, Pick<ListingTileProps, "badge">>;
  /** Dòng chú thích nhỏ dưới tiêu đề */
  note?: string;
  /** Nội dung cạnh tiêu đề, vd đồng hồ đếm ngược */
  aside?: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  const mode = useSearchStore((state) => state.mode);
  const items =
    mode === "hour" ? listings.filter((listing) => listing.hourSlots.length > 0) : listings;

  if (items.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className={className}>
      <Carousel opts={{ align: "start" }}>
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 id={headingId} className={TITLE}>
                {href ? (
                  <Link
                    href={href}
                    className="group inline-flex items-center gap-2 rounded-full focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {title}
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none">
                      <ArrowRight aria-hidden className="size-4" />
                    </span>
                  </Link>
                ) : (
                  title
                )}
              </h2>
              {aside}
            </div>
            {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            <CarouselPrevious aria-label="Xem chỗ ở trước" className={NAV_BUTTON} />
            <CarouselNext aria-label="Xem thêm chỗ ở" className={NAV_BUTTON} />
          </div>
        </div>

        <CarouselContent className="mt-4 -ml-3 sm:mt-6 sm:-ml-4">
          {items.map((listing) => (
            <CarouselItem
              key={listing.id}
              className="basis-[46%] pl-3 sm:basis-1/3 sm:pl-4 md:basis-1/4 lg:basis-1/5"
            >
              <ListingTile listing={listing} mode={mode} {...tiles?.[listing.id]} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </section>
  );
}
