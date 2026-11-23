import { BedDouble } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FavoriteButton } from "@/features/search/components/favorite-button";
import { ListingPhotos } from "@/features/search/components/listing-photos";
import { StarIcon } from "@/features/search/components/star-icon";
import {
  formatRating,
  formatVnd,
  isGuestFavorite,
  listingPrice,
  priceUnit,
  type Listing,
} from "@/features/search/listing";
import { ROOM_TYPES, type BookingMode } from "@/features/search/search-params";
import { cn } from "@/lib/utils";

export type ListingTileProps = {
  listing: Listing;
  mode: BookingMode;
  /**
   * - `row` (mặc định): ảnh vuông, gọn, cho hàng thẻ trượt ngang.
   * - `search`: ảnh 4:3 trượt qua mọi ảnh, nhiều dòng thông tin hơn, cho lưới kết quả tìm kiếm.
   */
  variant?: "row" | "search";
  /** Nhãn góc ảnh thay cho "Được khách yêu thích", vd "Đã đặt" hoặc "Giảm 25%" */
  badge?: string;
  className?: string;
};

const roomTypeLabel = (listing: Listing) =>
  ROOM_TYPES.find((type) => type.value === listing.roomType)?.label ?? "Chỗ ở";

/** Nút trượt ảnh chỉ hiện khi rê chuột hoặc focus bàn phím vào ảnh (kiểu `search`) */
const HOVER_NAV =
  "[&:not(:hover):not(:focus-within)_[data-slot=carousel-next]]:opacity-0 [&:not(:hover):not(:focus-within)_[data-slot=carousel-previous]]:opacity-0 [&_[data-slot^=carousel-n]]:transition-opacity [&_[data-slot^=carousel-p]]:transition-opacity";

/** Nút lưu trong suốt viền trắng, nằm trên ảnh (mọi kiểu thẻ) */
const HEART_ON_PHOTO =
  "absolute top-3 right-3 size-8 bg-transparent text-white shadow-none backdrop-blur-none hover:scale-110 hover:bg-transparent [&_svg]:size-6! [&_svg]:drop-shadow-[0_1px_2px_rgb(0_0_0/0.35)] [&_svg:not(.fill-destructive)]:fill-black/40";

/** Tên thẻ là liên kết tới trang phòng (khi có) */
function TitleLink({ href, children }: { href?: string; children: React.ReactNode }) {
  if (!href) return children;
  return (
    <Link href={href} className="hover:underline focus-visible:underline">
      {children}
    </Link>
  );
}

/** Điểm đánh giá, giống nhau ở mọi kiểu thẻ: ★ 8,6 (1.284) */
function Rating({ listing }: { listing: Listing }) {
  return (
    <p className="flex shrink-0 items-center gap-1">
      <StarIcon className="size-3" />
      <span className="sr-only">Điểm đánh giá</span>
      {formatRating(listing.rating)}
      <span className="text-muted-foreground">({listing.reviewCount.toLocaleString("vi-VN")})</span>
    </p>
  );
}

/**
 * Thẻ chỗ ở dạng dọc: ảnh, tên, khu vực, giá và điểm. Dùng cho hàng thẻ trượt ngang, lưới kết quả
 * tìm kiếm và các trang khác; độ rộng do khung chứa quyết định.
 */
export function ListingTile({
  listing,
  mode,
  variant = "row",
  badge,
  className,
}: ListingTileProps) {
  const isSearch = variant === "search";
  const photo = listing.photos[0];
  const price = listingPrice(listing, mode);
  const unit = priceUnit(listing, mode);
  const label = badge ?? (isGuestFavorite(listing) ? "Được khách yêu thích" : null);

  return (
    <article className={cn("flex flex-col", isSearch ? "gap-2" : "gap-2.5", className)}>
      {/* @container: nút trượt ảnh của ListingPhotos ẩn trên màn hình cảm ứng khi khung hẹp */}
      <div
        className={cn(
          "@container relative overflow-hidden bg-muted",
          isSearch ? cn("aspect-[4/3] rounded-[20px]", HOVER_NAV) : "aspect-square rounded-3xl",
        )}
      >
        {isSearch ? (
          <ListingPhotos
            photos={listing.photos}
            name={listing.name}
            indicator="dots"
            href={listing.href}
          />
        ) : photo ? (
          <>
            <Image
              src={photo}
              alt={listing.name}
              fill
              // Ảnh mẫu từ CDN đã cắt sẵn; có ảnh thật từ backend thì khai báo host trong
              // `images.remotePatterns` và bỏ `unoptimized` (giống ListingPhotos)
              unoptimized
              sizes="(min-width: 1024px) 14rem, (min-width: 640px) 30vw, 45vw"
              className="object-cover"
            />
            {/* Bàn phím đi qua liên kết ở tên thẻ, liên kết ảnh chỉ cho chuột / chạm */}
            {listing.href && (
              <Link href={listing.href} tabIndex={-1} aria-hidden className="absolute inset-0" />
            )}
          </>
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-primary/15 via-accent to-muted">
            <BedDouble aria-hidden className="size-10 text-primary/40" />
          </div>
        )}
        {label && (
          // Cao bằng nút lưu (h-8, cùng top-3) để chữ và trái tim thẳng tâm; chừa chỗ cho nút lưu
          // bên phải, thẻ hẹp thì chữ tự rút gọn. `leading-8` phải đứng sau cỡ chữ, nếu không cn()
          // (tailwind-merge) bỏ nó vì `text-xs` đã có line-height riêng
          <span
            className={cn(
              "absolute top-3 left-3 h-8 max-w-[calc(100%-3.75rem)] truncate rounded-full bg-card/95 font-semibold shadow-sm backdrop-blur",
              isSearch ? "px-3 text-[13px] leading-8" : "px-2.5 text-xs leading-8",
            )}
          >
            {label}
          </span>
        )}
        <FavoriteButton name={listing.name} className={HEART_ON_PHOTO} />
      </div>

      {isSearch ? (
        <div className="min-w-0 px-1 text-[15px] leading-[1.35]">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 truncate font-semibold">
              <TitleLink href={listing.href}>
                {roomTypeLabel(listing)} tại {listing.area}
              </TitleLink>
            </h3>
            <Rating listing={listing} />
          </div>
          <p className="truncate text-muted-foreground">{listing.name}</p>
          {listing.shortDescription && (
            <p className="truncate text-muted-foreground">{listing.shortDescription}</p>
          )}
          <p className="mt-1.5">
            <span className="font-semibold underline underline-offset-2">{formatVnd(price)}</span>
            {unit && <span className="text-muted-foreground"> {unit}</span>}
          </p>
        </div>
      ) : (
        <div className="min-w-0 px-0.5 text-sm leading-snug">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 truncate font-semibold">
              <TitleLink href={listing.href}>{listing.name}</TitleLink>
            </h3>
            <Rating listing={listing} />
          </div>
          <p className="truncate text-muted-foreground">{listing.area}</p>
          <p className="mt-0.5 text-muted-foreground">
            <span className="font-semibold text-foreground">{formatVnd(price)}</span>
            {unit && ` ${unit}`}
          </p>
        </div>
      )}
    </article>
  );
}
