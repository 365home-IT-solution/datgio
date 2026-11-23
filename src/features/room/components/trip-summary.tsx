"use client";

import Image from "next/image";
import { PillButton } from "@/components/form/pill-button";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { ChosenSlots, PriceBreakdown } from "@/features/room/components/booking-summary";
import { scrollToCalendar, useRoomBooking } from "@/features/room/components/room-booking-context";
import { StarIcon } from "@/features/search/components/star-icon";
import { formatRating, formatVnd, isGuestFavorite } from "@/features/search/listing";

/**
 * Thẻ tóm tắt chuyến đi ở trang xác nhận đặt phòng: phòng, chính sách huỷ, thời gian ("Thay đổi"
 * đóng trang xác nhận và cuộn tới lịch), số khách, dịch vụ thêm, chi tiết giá.
 */
export function TripSummary() {
  const { room, chosen, guests, setGuests, serviceCounts, setCheckoutOpen } = useRoomBooking();
  const { listing } = room;
  const services = room.services.filter((service) => (serviceCounts[service.id] ?? 0) > 0);

  const changeSlots = () => {
    setCheckoutOpen(false);
    // Đợi trang xác nhận đóng xong (300ms) rồi mới cuộn tới lịch
    setTimeout(scrollToCalendar, 320);
  };

  return (
    <div className="rounded-3xl border p-6">
      <div className="flex items-center gap-4">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-muted">
          {room.photos[0] && (
            <Image
              src={room.photos[0]}
              alt=""
              fill
              unoptimized
              sizes="6rem"
              className="object-cover"
            />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-lg leading-snug font-semibold">
            Phòng {room.name} · {listing.name}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs">
            <StarIcon className="size-3" />
            {formatRating(listing.rating)} ({listing.reviewCount.toLocaleString("vi-VN")})
            {isGuestFavorite(listing) && <span> · Được khách yêu thích</span>}
          </p>
        </div>
      </div>

      <div className="mt-6 divide-y border-t text-sm [&>div]:py-5 [&>div:last-child]:pb-0">
        <div>
          <p className="font-semibold">Huỷ đặt phòng</p>
          <p className="mt-1 text-muted-foreground">
            Hoàn từ 70% tiền phòng khi huỷ, phí xử lý 10%.
          </p>
        </div>
        <div>
          <div className="flex items-start justify-between gap-4">
            <p className="font-semibold">Thời gian</p>
            <PillButton onClick={changeSlots}>Thay đổi</PillButton>
          </div>
          <div className="mt-1">
            {chosen.length > 0 ? (
              <ChosenSlots />
            ) : (
              <span className="text-muted-foreground">Chưa chọn khung giờ</span>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Khách</p>
            <p className="mt-1 text-muted-foreground">
              {guests} khách · tối đa {room.maxGuests}
            </p>
          </div>
          <QuantityStepper
            label="khách"
            value={guests}
            min={1}
            max={room.maxGuests}
            onChange={setGuests}
          />
        </div>
        {services.length > 0 && (
          <div>
            <p className="font-semibold">Dịch vụ thêm</p>
            <div className="mt-1 space-y-1">
              {services.map((service) => (
                <p key={service.id} className="flex justify-between gap-4">
                  <span>
                    {service.name} × {serviceCounts[service.id]}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatVnd(service.price * (serviceCounts[service.id] ?? 0))}
                  </span>
                </p>
              ))}
            </div>
          </div>
        )}
        {chosen.length > 0 && (
          <div>
            <p className="mb-3 font-semibold">Chi tiết giá</p>
            <PriceBreakdown />
          </div>
        )}
      </div>
    </div>
  );
}
