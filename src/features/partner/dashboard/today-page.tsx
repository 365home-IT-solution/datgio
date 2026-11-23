"use client";

import { BookOpen } from "lucide-react";
import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BookingCard } from "@/features/partner/dashboard/booking-card";
import { EmptyState } from "@/features/partner/dashboard/empty-state";
import { ListingFilterDialog } from "@/features/partner/dashboard/listing-filter-dialog";
import { toDateValue } from "@/features/partner/listing-draft";
import type { Booking } from "@/features/partner/partner-data";
import { APPEAR } from "@/features/partner/motion";
import { usePartnerStore } from "@/features/partner/partner-store";
import { cn } from "@/lib/utils";

type Tab = "today" | "upcoming";

const PILL =
  "h-11 rounded-full bg-muted px-5 text-sm font-medium data-[state=on]:bg-foreground data-[state=on]:text-background hover:bg-muted/80";

/** Hôm nay: lượt đặt nhận/trả phòng hoặc đang ở hôm nay; Sắp tới: lượt đặt các ngày sau. Lọc theo bài đăng. */
export function TodayPage() {
  const listings = usePartnerStore((state) => state.listings);
  const bookings = usePartnerStore((state) => state.bookings);
  const [tab, setTab] = useState<Tab>("today");
  const [filter, setFilter] = useState<string[]>([]);
  const today = toDateValue(new Date());

  const visible = bookings.filter(
    (booking) =>
      booking.status !== "cancelled" && (filter.length === 0 || filter.includes(booking.listingId)),
  );
  const listingOf = (booking: Booking) => listings.find((item) => item.id === booking.listingId);

  const groups: { title: string; items: Booking[] }[] =
    tab === "today"
      ? [
          {
            title: "Nhận phòng hôm nay",
            items: visible.filter((booking) => booking.checkIn === today),
          },
          {
            title: "Trả phòng hôm nay",
            items: visible.filter(
              (booking) => !booking.slotId && booking.checkOut === today && booking.checkIn < today,
            ),
          },
          {
            title: "Đang ở",
            items: visible.filter(
              (booking) => !booking.slotId && booking.checkIn < today && today < booking.checkOut,
            ),
          },
        ]
      : [
          {
            title: "Sắp tới",
            items: visible
              .filter((booking) => booking.checkIn > today)
              .sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
          },
        ];
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-12">
      <h1 className="sr-only">Hôm nay</h1>
      <div className="flex items-center justify-between gap-3">
        <span className="w-11 sm:w-24" aria-hidden />
        <ToggleGroup
          type="single"
          spacing={2}
          value={tab}
          onValueChange={(value) => value && setTab(value as Tab)}
          aria-label="Thời gian"
        >
          <ToggleGroupItem value="today" className={PILL}>
            Hôm nay
          </ToggleGroupItem>
          <ToggleGroupItem value="upcoming" className={PILL}>
            Sắp tới
          </ToggleGroupItem>
        </ToggleGroup>
        <ListingFilterDialog listings={listings} value={filter} onApply={setFilter} />
      </div>

      <div key={tab} className={cn("flex flex-col gap-6", APPEAR)}>
        {total === 0 ? (
          <EmptyState
            icon={BookOpen}
            image={{ src: "/icons/no-bookings.png", width: 1536, height: 1024 }}
            title={
              tab === "today" ? "Bạn không có lượt đặt nào" : "Bạn không có lượt đặt sắp tới nào"
            }
            description="Lượt đặt của khách sẽ hiện ở đây khi bài đăng đã được duyệt và khách đặt phòng."
          />
        ) : (
          groups
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <section key={group.title} className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">
                  {group.title} ({group.items.length})
                </h2>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((booking) => (
                    <BookingCard key={booking.id} booking={booking} listing={listingOf(booking)} />
                  ))}
                </div>
              </section>
            ))
        )}
      </div>
    </div>
  );
}
