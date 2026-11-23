"use client";

import {
  Award,
  Bath,
  Car,
  ChevronDown,
  CookingPot,
  DoorOpen,
  PawPrint,
  Percent,
  Projector,
  Search,
  SlidersHorizontal,
  Sunrise,
  Trophy,
  WashingMachine,
  X,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PriceInput } from "@/features/search/components/price-input";
import {
  AMENITIES,
  countActiveFilters,
  EMPTY_FILTERS,
  HIGH_STARS,
  listingPrice,
  RATING_OPTIONS,
  type AmenityId,
  type Listing,
  type ListingFilters,
} from "@/features/search/listing";
import type { BookingMode } from "@/features/search/search-params";
import { cn } from "@/lib/utils";

const PRICE_STEP = 10_000;
const HISTOGRAM_BINS = 44;
/** Trọng số làm mượt biểu đồ: mỗi giá lan sang các cột lân cận thành dạng đường phân bố */
const SMOOTHING = [1, 3, 6, 9, 10, 9, 6, 3, 1];
/** Số tiện nghi hiện trước khi bấm "Hiển thị thêm" */
const AMENITIES_SHOWN = 6;

const AMENITY_ICONS: Record<AmenityId, LucideIcon> = {
  bathtub: Bath,
  balcony: Sunrise,
  kitchen: CookingPot,
  projector: Projector,
  washer: WashingMachine,
  parking: Car,
  pets: PawPrint,
};

/** Tiện nghi đưa lên mục "Được đề xuất cho bạn" */
const RECOMMENDED: AmenityId[] = ["washer", "kitchen", "parking", "bathtub"];

const PRICE_NOTE: Record<BookingMode, string> = {
  hour: "Giá khung giờ thấp nhất của mỗi chỗ ở",
  overnight: "Giá một đêm",
  day: "Giá mỗi ngày",
};

/** Viền đậm khi được chọn, dùng chung cho chip, ô và thẻ trong modal */
const SELECTED = "border-foreground bg-muted/60 shadow-[inset_0_0_0_1px_var(--foreground)]";
const CHIP =
  "h-10 gap-2 rounded-full border px-4 text-sm font-normal hover:border-foreground hover:bg-card [&_svg]:size-4";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="py-8 first:pt-6">
      <h3 id={id} className="text-lg font-medium">
        {title}
      </h3>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/**
 * Chia giá vào các cột để vẽ biểu đồ phân bố phía trên thanh trượt. Ít chỗ ở thì cột đếm thô
 * trông như vài cọc rời rạc, nên mỗi giá được lan sang cột lân cận (`SMOOTHING`).
 */
function priceHistogram(listings: Listing[], mode: BookingMode, maxPrice: number) {
  const bins = Array<number>(HISTOGRAM_BINS).fill(0);
  if (maxPrice <= 0) return bins;
  const half = Math.floor(SMOOTHING.length / 2);
  for (const listing of listings) {
    const price = listingPrice(listing, mode);
    const center = Math.min(HISTOGRAM_BINS - 1, Math.floor((price / maxPrice) * HISTOGRAM_BINS));
    SMOOTHING.forEach((weight, offset) => {
      const index = center + offset - half;
      if (index >= 0 && index < HISTOGRAM_BINS) bins[index] += weight;
    });
  }
  return bins;
}

/**
 * Nút "Bộ lọc" và modal bộ lọc: đề xuất, điểm đánh giá, khoảng giá (biểu đồ + thanh trượt), tiện
 * nghi, tùy chọn đặt phòng, chỗ ở nổi bật, tìm theo tên. Áp dụng ngay khi đổi; chân modal báo số
 * kết quả và có nút xoá tất cả.
 */
export function FilterDialog({
  filters,
  onChange,
  listings,
  mode,
  maxPrice,
  resultCount,
  triggerClassName,
  iconOnly = false,
}: {
  filters: ListingFilters;
  onChange: (filters: ListingFilters) => void;
  /** Mọi chỗ ở trước khi lọc, để vẽ biểu đồ giá */
  listings: Listing[];
  mode: BookingMode;
  /** Giá cao nhất, làm mức trần thanh trượt */
  maxPrice: number;
  resultCount: number;
  triggerClassName?: string;
  /** Nút mở chỉ có icon (thanh trên cùng trang kết quả trên điện thoại) */
  iconOnly?: boolean;
}) {
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [nameOpen, setNameOpen] = useState(filters.query !== "");
  const active = countActiveFilters(filters);
  const [low, high] = filters.priceRange ?? [0, maxPrice];
  const histogram = priceHistogram(listings, mode, maxPrice);
  const tallest = Math.max(1, ...histogram);

  const set = (patch: Partial<ListingFilters>) => onChange({ ...filters, ...patch });
  const toggleAmenity = (id: AmenityId) =>
    set({
      amenities: filters.amenities.includes(id)
        ? filters.amenities.filter((item) => item !== id)
        : [...filters.amenities, id],
    });
  /** Giữ khoảng giá hợp lệ (trong [0, trần], thấp ≤ cao); cả khoảng = không lọc giá. */
  const setPrice = (from: number, to: number) => {
    const clamp = (value: number) => Math.min(Math.max(value, 0), maxPrice);
    const [a, b] = [clamp(from), clamp(to)].sort((x, y) => x - y);
    set({ priceRange: a === 0 && b === maxPrice ? null : [a, b] });
  };

  const amenityChip = (id: AmenityId) => {
    const amenity = AMENITIES.find((item) => item.id === id);
    const Icon = AMENITY_ICONS[id];
    const on = filters.amenities.includes(id);
    return (
      <Button
        key={id}
        type="button"
        variant="outline"
        aria-pressed={on}
        onClick={() => toggleAmenity(id)}
        className={cn(CHIP, on && SELECTED)}
      >
        <Icon aria-hidden />
        {amenity?.label}
      </Button>
    );
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={
            iconOnly ? (active > 0 ? `Bộ lọc, đang dùng ${active}` : "Bộ lọc") : undefined
          }
          className={triggerClassName}
        >
          <SlidersHorizontal aria-hidden />
          {!iconOnly && (active > 0 ? `Bộ lọc (${active})` : "Bộ lọc")}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex max-h-[min(820px,90dvh)] w-[calc(100%-2rem)] max-w-[568px] flex-col gap-0 overflow-hidden rounded-[32px] p-0 sm:max-w-[568px]",
          // Điện thoại: tấm trượt từ dưới lên, rộng hết màn hình, bo hai góc trên
          "max-sm:top-auto max-sm:bottom-0 max-sm:h-[92dvh] max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom",
        )}
      >
        <header className="relative flex h-16 shrink-0 items-center justify-center border-b px-16">
          <DialogTitle className="text-base font-semibold">Bộ lọc</DialogTitle>
          <DialogDescription className="sr-only">
            Thu hẹp kết quả theo giá, điểm đánh giá, tiện nghi và tùy chọn đặt phòng.
          </DialogDescription>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Đóng"
              className="absolute top-1/2 right-5 size-8 -translate-y-1/2 rounded-full"
            >
              <X aria-hidden />
            </Button>
          </DialogClose>
        </header>

        <div className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain px-6">
          <Section title="Được đề xuất cho bạn">
            <div className="grid grid-cols-4 gap-3">
              {RECOMMENDED.map((id) => {
                const Icon = AMENITY_ICONS[id];
                const on = filters.amenities.includes(id);
                return (
                  <Button
                    key={id}
                    type="button"
                    variant="outline"
                    aria-pressed={on}
                    onClick={() => toggleAmenity(id)}
                    className="group h-auto flex-col justify-start gap-2 border-0 bg-transparent p-0 font-normal whitespace-normal hover:bg-transparent"
                  >
                    <span
                      className={cn(
                        "flex aspect-square w-full items-center justify-center rounded-2xl border transition-colors group-hover:border-foreground",
                        on && SELECTED,
                      )}
                    >
                      <Icon aria-hidden className="size-8! text-primary" strokeWidth={1.5} />
                    </span>
                    <span className="text-center text-sm leading-tight">
                      {AMENITIES.find((item) => item.id === id)?.label}
                    </span>
                  </Button>
                );
              })}
            </div>
          </Section>

          <Section title="Điểm đánh giá">
            <ToggleGroup
              type="single"
              spacing={0}
              value={filters.minRating === null ? "all" : String(filters.minRating)}
              onValueChange={(value) =>
                value && set({ minRating: value === "all" ? null : Number(value) })
              }
              aria-label="Điểm đánh giá tối thiểu"
              className="grid w-full grid-cols-4 rounded-2xl border p-1"
            >
              {(["all", ...RATING_OPTIONS.map(String)] as const).map((value) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  aria-label={value === "all" ? "Mọi điểm" : `Từ ${value} điểm`}
                  className="h-12 rounded-xl! border border-transparent text-sm font-normal hover:bg-muted data-[state=on]:border-foreground data-[state=on]:bg-card data-[state=on]:font-medium data-[state=on]:shadow-sm"
                >
                  {value === "all" ? "Bất kỳ" : `${value}+`}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Section>

          <Section title="Khoảng giá" description={PRICE_NOTE[mode]}>
            <div className="px-3">
              {/* Biểu đồ phân bố giá; cột trong khoảng đang chọn tô màu */}
              <div aria-hidden className="flex h-16 items-end gap-[2px]">
                {histogram.map((count, index) => {
                  const binStart = (index / HISTOGRAM_BINS) * maxPrice;
                  const inRange = binStart >= low - maxPrice / HISTOGRAM_BINS && binStart <= high;
                  return (
                    <span
                      key={index}
                      style={{
                        height: `${(count / tallest) * 100}%`,
                      }}
                      className={cn(
                        "flex-1 rounded-t-[2px] transition-colors",
                        inRange ? "bg-primary" : "bg-muted-foreground/25",
                      )}
                    />
                  );
                })}
              </div>
              <Slider
                min={0}
                max={maxPrice}
                step={PRICE_STEP}
                value={[low, high]}
                minStepsBetweenThumbs={1}
                onValueChange={([from, to]) => setPrice(from, to)}
                aria-label="Khoảng giá"
                // Đường trượt nằm đúng chân biểu đồ; nút kéo tròn trắng lớn có viền, thanh mảnh như ảnh mẫu
                className="[&_[data-slot=slider-thumb]]:size-7 [&_[data-slot=slider-thumb]]:border [&_[data-slot=slider-thumb]]:border-border [&_[data-slot=slider-thumb]]:bg-card [&_[data-slot=slider-thumb]]:shadow-md [&_[data-slot=slider-track]]:h-0.5"
              />
            </div>
            <div className="mt-6 flex items-end justify-between gap-4">
              <PriceInput
                label="Tối thiểu"
                value={low}
                onCommit={(value) => setPrice(value, high)}
                className="w-36 items-center"
                labelClassName="text-center"
                inputClassName="h-14 text-center"
              />
              <PriceInput
                label="Tối đa"
                value={high}
                onCommit={(value) => setPrice(low, value)}
                className="w-36 items-center"
                labelClassName="text-center"
                inputClassName="h-14 text-center"
              />
            </div>
          </Section>

          <Section title="Tiện nghi">
            <div className="flex flex-wrap gap-3">
              {AMENITIES.slice(0, showAllAmenities ? undefined : AMENITIES_SHOWN).map((amenity) =>
                amenityChip(amenity.id),
              )}
            </div>
            {AMENITIES.length > AMENITIES_SHOWN && (
              <Button
                type="button"
                variant="link"
                aria-expanded={showAllAmenities}
                onClick={() => setShowAllAmenities((value) => !value)}
                className="mt-4 h-auto gap-1 px-0 font-semibold text-foreground underline underline-offset-4"
              >
                {showAllAmenities ? "Ẩn bớt" : "Hiển thị thêm"}
                <ChevronDown
                  aria-hidden
                  className={cn("transition-transform", showAllAmenities && "rotate-180")}
                />
              </Button>
            )}
          </Section>

          <Section title="Tùy chọn đặt phòng">
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                aria-pressed={filters.onlyAvailable}
                onClick={() => set({ onlyAvailable: !filters.onlyAvailable })}
                className={cn(CHIP, filters.onlyAvailable && SELECTED)}
              >
                <DoorOpen aria-hidden />
                Còn phòng trống
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-pressed={filters.onlyDiscount}
                onClick={() => set({ onlyDiscount: !filters.onlyDiscount })}
                className={cn(CHIP, filters.onlyDiscount && SELECTED)}
              >
                <Percent aria-hidden />
                Đang giảm giá
              </Button>
            </div>
          </Section>

          <Section title="Chỗ ở nổi bật">
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    key: "guestFavorite",
                    Icon: Trophy,
                    title: "Được khách yêu thích",
                    text: "Chỗ ở có điểm đánh giá từ 9 trở lên",
                  },
                  {
                    key: "highStars",
                    Icon: Award,
                    title: `Khách sạn ${HIGH_STARS} sao trở lên`,
                    text: `Khách sạn được xếp hạng từ ${HIGH_STARS} sao`,
                  },
                ] as const
              ).map(({ key, Icon, title, text }) => (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  aria-pressed={filters[key]}
                  onClick={() => set({ [key]: !filters[key] })}
                  className={cn(
                    "h-auto flex-col items-start gap-2 rounded-2xl border p-4 text-left font-normal whitespace-normal hover:border-foreground hover:bg-card",
                    filters[key] && SELECTED,
                  )}
                >
                  <Icon aria-hidden className="size-7! text-primary" strokeWidth={1.5} />
                  <span className="font-semibold">{title}</span>
                  <span className="text-sm text-muted-foreground">{text}</span>
                </Button>
              ))}
            </div>
          </Section>

          {/* Mục thu gọn như "Loại nhà/phòng" của mẫu */}
          <section className="py-2">
            <Button
              type="button"
              variant="ghost"
              aria-expanded={nameOpen}
              onClick={() => setNameOpen((value) => !value)}
              className="h-auto w-full justify-between rounded-none px-0 py-6 text-lg font-medium hover:bg-transparent"
            >
              Tìm theo tên chỗ ở
              <ChevronDown
                aria-hidden
                className={cn("size-5! transition-transform", nameOpen && "rotate-180")}
              />
            </Button>
            {nameOpen && (
              <div className="relative pb-6">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-6 left-4 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  value={filters.query}
                  onChange={(event) => set({ query: event.target.value })}
                  placeholder="Tên chỗ ở hoặc khu vực"
                  aria-label="Tìm theo tên chỗ ở hoặc khu vực"
                  className="h-12 rounded-full pl-10"
                />
              </div>
            )}
          </section>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t px-6 py-4">
          <Button
            type="button"
            variant="ghost"
            disabled={active === 0}
            onClick={() => onChange(EMPTY_FILTERS)}
            className="h-auto rounded-full px-2 font-semibold underline underline-offset-4 hover:bg-muted"
          >
            Xóa tất cả
          </Button>
          <DialogClose asChild>
            <Button type="button" className="h-12 rounded-full px-6 text-base font-semibold">
              Hiển thị {resultCount} chỗ ở
            </Button>
          </DialogClose>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
