"use client";

import { ArrowLeft } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterDialog } from "@/features/search/components/filter-dialog";
import { ListingTile } from "@/features/search/components/listing-tile";
import { SearchMobile } from "@/features/search/components/search-mobile";
import { SortSelect } from "@/features/search/components/sort-select";
import {
  AMENITIES,
  countActiveFilters,
  EMPTY_FILTERS,
  filterListings,
  priceCeiling,
  sortListings,
  type AmenityId,
  type Listing,
  type ListingFilters as Filters,
  type SortOption,
} from "@/features/search/listing";
import type { BookingMode } from "@/features/search/search-params";
import { routes } from "@/constants/routes";
import { useIsWide } from "@/hooks/use-is-wide";
import { cn } from "@/lib/utils";

// Leaflet cần `window` → chỉ tải trên trình duyệt
const ListingMap = dynamic(
  () => import("@/features/search/components/listing-map").then((module) => module.ListingMap),
  { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted" /> },
);

const CHIP =
  "h-[34px] shrink-0 rounded-full border bg-card px-4 text-xs font-normal hover:border-foreground hover:bg-card";
const CHIP_ON = "border-foreground bg-muted font-medium hover:bg-muted";

/** Màn hình nhỏ: chiều cao thanh cố định trên cùng (thanh tìm kiếm 80px + hàng chip 46px + viền) */
const MOBILE_BAR_HEIGHT = 127;
/** Tấm trượt danh sách lên tới gần mép này (px tính từ đỉnh màn hình) thì thu hàng chip lại */
const COLLAPSE_AT = MOBILE_BAR_HEIGHT + 12;

/**
 * Trang kết quả: hàng chip lọc nhanh, lưới thẻ chỗ ở bên trái và bản đồ nhãn giá dính bên phải
 * (màn hình lớn). Màn hình nhỏ: thanh trên cùng (quay lại · tìm kiếm · bộ lọc), bản đồ làm nền và
 * danh sách trong tấm trượt phía trên.
 * Lọc và sắp xếp chạy trên trình duyệt với danh sách server trả về theo tiêu chí trên URL.
 */
export function SearchResults({
  listings,
  mode,
  title,
  note,
}: {
  listings: Listing[];
  mode: BookingMode;
  /** Tiêu đề trang, vd "tại Thành phố Cần Thơ" (đứng sau số chỗ ở) */
  title: string;
  /** Dòng chú thích nhỏ dưới tiêu đề */
  note?: string;
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortOption>("relevance");
  const [activeId, setActiveId] = useState<string | null>(null);
  // Bản đồ: màn hình lớn ở cột bên phải, màn hình nhỏ làm nền phía sau tấm trượt danh sách
  const isWide = useIsWide();
  const sheetRef = useRef<HTMLDivElement>(null);
  // Màn hình nhỏ: kéo danh sách lên tới đầu thì thu hàng chip lại cho rộng chỗ, kéo xuống thì hiện lại
  const [chipsHidden, setChipsHidden] = useState(false);
  const maxPrice = priceCeiling(listings, mode);
  const active = countActiveFilters(filters);

  const results = useMemo(
    () => sortListings(filterListings(listings, filters, mode), sort, mode),
    [listings, filters, sort, mode],
  );

  const toggleAmenity = (id: AmenityId) =>
    setFilters({
      ...filters,
      amenities: filters.amenities.includes(id)
        ? filters.amenities.filter((item) => item !== id)
        : [...filters.amenities, id],
    });

  const selectFromMap = (id: string) => {
    setActiveId(id);
    document
      .getElementById(`result-${id}`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  useEffect(() => {
    if (isWide) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = sheetRef.current?.getBoundingClientRect().top;
      if (top !== undefined) setChipsHidden(top <= COLLAPSE_AT);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Trang có thể mở lại ở vị trí đã cuộn
    frame = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [isWide]);
  const collapsed = chipsHidden && !isWide;

  const filterProps = {
    filters,
    onChange: setFilters,
    listings,
    mode,
    maxPrice,
    resultCount: results.length,
  };

  return (
    <>
      {/* Thanh trên cùng (màn hình nhỏ) + chip lọc nhanh: một khối. Màn hình lớn dính dưới header
          chung. Màn hình nhỏ: cố định sát mép trên (header chung ẩn) và có khoảng đệm giữ chỗ bên dưới,
          nên khi hàng chip thu lại thì danh sách không bị giật */}
      <div className="fixed inset-x-0 top-0 z-40 border-b bg-background lg:sticky lg:top-20 lg:-mx-12">
        <div className="flex items-center gap-2 px-4 py-3 sm:px-6 lg:hidden">
          <Button asChild variant="ghost" size="icon" className="size-10 shrink-0 rounded-full">
            <Link href={routes.home} aria-label="Về trang chủ">
              <ArrowLeft aria-hidden className="size-5" />
            </Link>
          </Button>
          <SearchMobile stacked className="h-14 min-w-0 flex-1 px-5" />
          <FilterDialog
            {...filterProps}
            iconOnly
            triggerClassName={cn(
              "size-10 shrink-0 rounded-full border p-0 hover:border-foreground hover:bg-card",
              active > 0 && CHIP_ON,
            )}
          />
        </div>
        {/* Chip: canh giữa; không đủ chỗ thì canh trái và cuộn ngang. Thu lại bằng grid-rows để chiều
            cao chuyển động mượt */}
        <div
          aria-hidden={collapsed || undefined}
          inert={collapsed || undefined}
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
            collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
          )}
        >
          {/* Lớp min-h-0 không có lề để thu được về 0; lề nằm ở hàng chip bên trong */}
          <div className="min-h-0 overflow-hidden">
            <div className="flex [scrollbar-width:none] justify-center-safe gap-2 overflow-x-auto px-4 pb-3 sm:px-6 lg:px-12 lg:pt-3">
              <FilterDialog
                {...filterProps}
                triggerClassName={cn(CHIP, "max-lg:hidden", active > 0 && CHIP_ON)}
              />
              <span aria-hidden className="my-1.5 w-px shrink-0 bg-border max-lg:hidden" />
              {AMENITIES.map((amenity) => {
                const on = filters.amenities.includes(amenity.id);
                return (
                  <Button
                    key={amenity.id}
                    type="button"
                    variant="outline"
                    aria-pressed={on}
                    onClick={() => toggleAmenity(amenity.id)}
                    className={cn(CHIP, on && CHIP_ON)}
                  >
                    {amenity.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {/* Giữ chỗ cho thanh cố định trên cùng (màn hình nhỏ) */}
      <div aria-hidden style={{ height: MOBILE_BAR_HEIGHT }} className="lg:hidden" />

      {/* Màn hình nhỏ: bản đồ cố định làm nền ngay dưới thanh tìm kiếm (hàng chip phủ lên mép trên,
          khi chip thu lại thì không lộ khoảng trống), danh sách nằm trong tấm trượt; cuộn trang thì
          tấm trượt phủ dần lên bản đồ */}
      {!isWide && (
        <div className="fixed inset-x-0 top-20 z-0 h-[calc(62dvh-5rem)] lg:hidden">
          <ListingMap listings={results} mode={mode} activeId={activeId} onSelect={selectFromMap} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.03fr)] lg:gap-12">
        <div
          ref={sheetRef}
          className="relative z-10 -mx-4 mt-[calc(50dvh-8.5rem)] min-w-0 rounded-t-[28px] bg-background px-4 pt-3 pb-12 shadow-[0_-8px_24px_rgb(0_0_0/0.12)] sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-0 lg:rounded-none lg:p-0 lg:shadow-none"
        >
          {/* Thanh kéo của tấm trượt (chỉ để nhận biết, cuộn trang để kéo lên) */}
          <span
            aria-hidden
            className="mx-auto mb-4 block h-1 w-10 rounded-full bg-muted-foreground/30 lg:hidden"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 max-lg:flex-col max-lg:text-center">
            <div>
              <h1 className="text-base font-semibold lg:text-xl" aria-live="polite">
                {results.length} chỗ ở {title}
              </h1>
              {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
            </div>
            <SortSelect
              value={sort}
              onChange={setSort}
              className="h-9 text-xs sm:h-10 sm:min-w-60 sm:text-sm"
            />
          </div>

          {results.length > 0 ? (
            <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2">
              {results.map((listing) => (
                <li
                  key={listing.id}
                  id={`result-${listing.id}`}
                  // Rê chuột / focus vào thẻ làm nổi nhãn giá tương ứng trên bản đồ
                  onMouseEnter={() => setActiveId(listing.id)}
                  onFocus={() => setActiveId(listing.id)}
                >
                  <ListingTile listing={listing} mode={mode} variant="search" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-3xl border border-dashed p-10 text-center">
              <p className="text-lg font-medium">Không có chỗ ở phù hợp bộ lọc</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Thử nới khoảng giá hoặc bỏ bớt tiện ích đã chọn.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 rounded-full"
                onClick={() => setFilters(EMPTY_FILTERS)}
              >
                Xoá bộ lọc
              </Button>
            </div>
          )}
        </div>

        {/* Bản đồ dính khi cuộn danh sách (màn hình lớn) */}
        {isWide && (
          <div>
            {/* Dính dưới header (80px) + hàng chip (59px) + 24px; cách đáy màn hình 24px */}
            <div className="sticky top-[10.2rem] h-[calc(100dvh-11.7rem)] overflow-hidden rounded-[20px]">
              <ListingMap
                listings={results}
                mode={mode}
                activeId={activeId}
                onSelect={selectFromMap}
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
