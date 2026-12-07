"use client";

import { MapPin } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { ReviewRow } from "@/features/partner/components/review-row";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useDraftStore } from "@/features/partner/draft-store";
import {
  AMENITY_GROUPS,
  DISCOUNTS,
  formatAddress,
  formatDate,
  formatPrice,
  HIGHLIGHTS,
  isPricingComplete,
  MIN_PHOTOS,
  PLACE_TYPES,
  PROPERTY_TYPES,
  SAFETY_ITEMS,
  WEEKDAYS,
  type StepId,
} from "@/features/partner/listing-draft";

const AMENITY_LABELS = new Map<string, string>(
  AMENITY_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item.label])),
);

/** Xem lại bài đăng trước khi đăng phòng. Thiếu thông tin thì nhắc quay lại đúng bước. */
export function ReviewStep() {
  const draft = useDraftStore();
  const property = PROPERTY_TYPES.find((type) => type.id === draft.propertyType);
  const place = PLACE_TYPES.find((type) => type.id === draft.placeType);
  const cover = draft.photos[0];
  const { guests, bedrooms, beds, bathrooms } = draft.basics;

  const highlights = HIGHLIGHTS.filter((item) => draft.highlights.includes(item.id));
  const discounts =
    draft.pricingMode === "hourly"
      ? draft.timeSlots.flatMap((slot) => {
          const discount = draft.slotDiscounts[slot.id];
          return discount
            ? [
                `${slot.name} −${discount.percent}% (${formatDate(discount.from)}–${formatDate(discount.to)})`,
              ]
            : [];
        })
      : DISCOUNTS.flatMap((item) => {
          const discount = draft.discounts[item.id];
          if (!discount) return [];
          const days =
            discount.weekdays.length === WEEKDAYS.length
              ? "cả tuần"
              : discount.weekdays.length > 0
                ? WEEKDAYS.filter((day) => discount.weekdays.includes(day.id))
                    .map((day) => day.short)
                    .join(", ")
                : "không áp dụng theo thứ";
          const holidayNames = draft.daily.holidays
            .filter((holiday) => discount.holidays.includes(holiday.id))
            .map((holiday) => holiday.name);
          const holidays =
            holidayNames.length > 0
              ? `ngày lễ: ${holidayNames.join(", ")}`
              : "không áp dụng ngày lễ";
          return [
            `${item.label} −${discount.percent}% (${formatDate(discount.from)}–${formatDate(discount.to)}) · ${days} · ${holidays}`,
          ];
        });
  const safety = SAFETY_ITEMS.filter((item) => draft.safety.includes(item.id));

  const missing: { step: StepId; text: string; action: string }[] = [];
  if (draft.photos.length < MIN_PHOTOS) {
    missing.push({
      step: "photos",
      text: `Cần ít nhất ${MIN_PHOTOS} ảnh.`,
      action: "Thêm ảnh",
    });
  }
  if (!draft.title.trim()) {
    missing.push({ step: "title", text: "Bài đăng chưa có tiêu đề.", action: "Đặt tiêu đề" });
  }
  if (!draft.description.trim()) {
    missing.push({ step: "description", text: "Bài đăng chưa có mô tả.", action: "Viết mô tả" });
  }
  if (!isPricingComplete(draft)) {
    missing.push({ step: "pricing-mode", text: "Chưa thiết lập giá.", action: "Đặt giá" });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-6 sm:py-10">
      <StepHeading
        title="Xem lại bài đăng của bạn"
        description="Đây là những gì khách sẽ thấy. Đăng phòng xong, datgio.vn sẽ liên hệ để ký hợp đồng hợp tác."
      />
      <div className="grid gap-6 rounded-3xl border p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:p-6">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
          {cover && (
            <Image src={cover.url} alt="Ảnh bìa" fill unoptimized className="object-cover" />
          )}
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-primary">
            {[property?.label, place?.label].filter(Boolean).join(" · ")}
          </p>
          <h2 className="text-xl font-semibold text-balance">
            {draft.title.trim() || "Chưa có tiêu đề"}
          </h2>
          <p className="flex items-start gap-2 text-sm">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
            {formatAddress(draft.address)}
          </p>
          <p className="text-sm text-muted-foreground">
            {guests} khách · {bedrooms} phòng ngủ · {beds} giường · {bathrooms} phòng tắm
          </p>
          {draft.description.trim() && (
            <p className="line-clamp-4 text-sm whitespace-pre-line">{draft.description}</p>
          )}
        </div>
      </div>

      <dl className="rounded-3xl border px-4 sm:px-6">
        {highlights.length > 0 && (
          <ReviewRow label="Điểm nổi bật">
            {highlights.map((item) => item.label).join(", ")}
          </ReviewRow>
        )}
        {draft.amenities.length > 0 && (
          <ReviewRow label="Tiện nghi">
            {draft.amenities.flatMap((id) => AMENITY_LABELS.get(id) ?? []).join(", ")}
          </ReviewRow>
        )}
        <ReviewRow label="Giá">
          {draft.pricingMode === "hourly" && draft.timeSlots.length > 0 && (
            <ul className="flex flex-col gap-1">
              {draft.timeSlots.map((slot) => (
                <li key={slot.id}>
                  {slot.name || "Khung giờ"} ({slot.start}–{slot.end}):{" "}
                  <span className="font-medium">
                    {slot.price ? formatPrice(slot.price) : "chưa có giá"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {draft.pricingMode === "daily" && draft.daily.base && (
            <>
              <span className="font-medium">{formatPrice(draft.daily.base)}</span> / đêm · nhận
              phòng từ {draft.daily.checkIn}, trả phòng trước {draft.daily.checkOut}
              {Object.keys(draft.daily.weekdays).length > 0 &&
                ` · giá riêng ${Object.keys(draft.daily.weekdays).length} ngày trong tuần`}
              {draft.daily.holidays.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1">
                  {draft.daily.holidays.map((holiday) => (
                    <li key={holiday.id}>
                      {holiday.name} ({formatDate(holiday.from)}–{formatDate(holiday.to)}):{" "}
                      <span className="font-medium">
                        {holiday.price ? formatPrice(holiday.price) : "chưa có giá"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {!isPricingComplete(draft) && "Chưa thiết lập"}
        </ReviewRow>
        <ReviewRow label="Ưu đãi">
          {discounts.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {discounts.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : (
            "Không có"
          )}
        </ReviewRow>
        <ReviewRow label="Thông tin an toàn">
          {safety.length > 0 ? safety.map((item) => item.label).join(", ") : "Không có"}
        </ReviewRow>
        <ReviewRow label="Ảnh và vị trí">
          {draft.photos.length} ảnh · Vị trí {draft.exactLocation ? "chính xác" : "gần đúng"}
        </ReviewRow>
      </dl>

      {missing.map((item) => (
        <div
          key={item.step}
          role="alert"
          className="flex flex-col items-start gap-3 rounded-2xl bg-muted p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm">{item.text}</p>
          <Button type="button" variant="outline" onClick={() => draft.goTo(item.step)}>
            {item.action}
          </Button>
        </div>
      ))}
    </div>
  );
}
