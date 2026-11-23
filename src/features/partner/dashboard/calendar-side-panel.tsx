"use client";

import { CalendarSettingCard } from "@/features/partner/dashboard/calendar-setting-card";
import { CalendarSelectionActions } from "@/features/partner/dashboard/calendar-selection-actions";
import type { CalendarSetting } from "@/features/partner/dashboard/calendar-settings-sheet";
import { DISCOUNTS, formatDate, formatPrice, WEEKDAYS } from "@/features/partner/listing-draft";
import type { Listing } from "@/features/partner/partner-data";

function priceLines(listing: Listing): string[] {
  if (listing.pricingMode === "hourly") {
    return listing.timeSlots.map(
      (slot) => `${slot.name}: ${slot.price ? formatPrice(slot.price) : "chưa có giá"}`,
    );
  }
  const lines = [listing.daily.base ? `${formatPrice(listing.daily.base)} / đêm` : "Chưa có giá"];
  const weekdays = WEEKDAYS.filter((day) => listing.daily.weekdays[day.id]);
  if (weekdays.length) {
    lines.push(
      `Giá riêng: ${weekdays.map((day) => `${day.short} ${formatPrice(listing.daily.weekdays[day.id]!)}`).join(", ")}`,
    );
  }
  if (listing.daily.holidays.length) lines.push(`${listing.daily.holidays.length} ngày lễ`);
  return lines;
}

function discountLines(listing: Listing): string[] {
  if (listing.pricingMode === "hourly") {
    return listing.timeSlots.flatMap((slot) => {
      const discount = listing.slotDiscounts[slot.id];
      return discount ? [`${slot.name} −${discount.percent}% đến ${formatDate(discount.to)}`] : [];
    });
  }
  return DISCOUNTS.flatMap((item) => {
    const discount = listing.discounts[item.id];
    return discount ? [`${item.label} −${discount.percent}%`] : [];
  });
}

/**
 * Cột phải của trang Lịch (chỉ màn hình rộng; màn hình hẹp dùng nút bánh răng và thanh thao tác phía dưới).
 * Có ô đang chọn: đóng/mở phòng hoặc khoá/mở khung giờ. Không chọn: các thẻ mở bảng Cài đặt.
 */
export function CalendarSidePanel({
  listing,
  selectedCount,
  onOpenSetting,
  onBlock,
  onClear,
}: {
  listing: Listing;
  selectedCount: number;
  onOpenSetting: (tab: CalendarSetting) => void;
  onBlock: (blocked: boolean) => void;
  onClear: () => void;
}) {
  const hourly = listing.pricingMode === "hourly";
  const discounts = discountLines(listing);

  if (selectedCount > 0) {
    return (
      <CalendarSelectionActions
        variant="card"
        hourly={hourly}
        count={selectedCount}
        onBlock={onBlock}
        onClear={onClear}
      />
    );
  }

  return (
    <div className="flex flex-col">
      <CalendarSettingCard
        title={hourly ? "Giá các khung giờ" : "Mức giá"}
        lines={priceLines(listing)}
        onOpen={() => onOpenSetting("pricing")}
      />
      <CalendarSettingCard
        title="Ưu đãi giảm giá"
        lines={discounts.length ? discounts : ["Chưa có ưu đãi"]}
        onOpen={() => onOpenSetting("discounts")}
      />
      {!hourly && (
        <CalendarSettingCard
          title="Giờ nhận và trả phòng"
          lines={[
            `Nhận phòng từ ${listing.daily.checkIn}`,
            `Trả phòng trước ${listing.daily.checkOut}`,
          ]}
          onOpen={() => onOpenSetting("times")}
        />
      )}
      <div className="flex flex-col gap-1 py-5">
        <span className="text-base font-medium">{hourly ? "Khoá khung giờ" : "Đóng phòng"}</span>
        <span className="text-sm text-muted-foreground">
          {hourly
            ? "Chọn các ô trên lịch (hoặc bấm tiêu đề ngày để chọn cả ngày) rồi bấm Khoá."
            : "Chọn các ngày trên lịch rồi bấm Đóng phòng."}
        </span>
      </div>
    </div>
  );
}
