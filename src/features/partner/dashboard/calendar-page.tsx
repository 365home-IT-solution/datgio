"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { CalendarListingRail } from "@/features/partner/dashboard/calendar-listing-rail";
import { EmptyState } from "@/features/partner/dashboard/empty-state";
import { ListingCalendar } from "@/features/partner/dashboard/listing-calendar";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Trang Lịch: màn hình rộng chọn bài đăng ở cột trái (giữa màn hình); điện thoại chọn bằng nút ở đầu trang. */
export function CalendarPage() {
  const listings = usePartnerStore((state) => state.listings);
  const [listingId, setListingId] = useState<string | null>(null);
  const listing = listings.find((item) => item.id === listingId) ?? listings[0];

  if (!listing) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="Chưa có lịch nào"
        description="Lịch giá và lịch nhận khách hiện ở đây sau khi bạn đăng chỗ ở."
      >
        <Button asChild size="lg" className="rounded-full">
          <Link href={routes.partner}>Tạo bài đăng mới</Link>
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="flex w-full flex-1 items-start">
      <CalendarListingRail listings={listings} value={listing.id} onChange={setListingId} />
      <div className="min-w-0 flex-1 px-4 py-4 sm:px-6 md:py-6 lg:px-8 xl:py-0 xl:pr-0">
        <ListingCalendar
          key={listing.id}
          listing={listing}
          listings={listings}
          onPickListing={setListingId}
        />
      </div>
    </div>
  );
}
