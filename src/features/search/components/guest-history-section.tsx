"use client";

import { ListingRow } from "@/features/search/components/listing-row";
import type { GuestHistory } from "@/features/search/guest-history";

/**
 * "Phòng của bạn": một hàng gồm phòng đã đặt (nhãn "Đã đặt", trước) rồi phòng đã xem gần đây.
 * Chưa có gì thì không hiện.
 */
export function GuestHistorySection({
  history,
  className,
}: {
  history: GuestHistory;
  className?: string;
}) {
  const { viewed, booked, isSample } = history;
  const bookedIds = new Set(booked.map((listing) => listing.id));

  return (
    <ListingRow
      title="Phòng của bạn"
      note={isSample ? "Dữ liệu mẫu (chỉ khi chạy dev): tên và giá là hư cấu." : undefined}
      // Phòng đã đặt thì chỉ hiện một lần, với nhãn "Đã đặt"
      listings={[...booked, ...viewed.filter((listing) => !bookedIds.has(listing.id))]}
      tiles={Object.fromEntries(booked.map((listing) => [listing.id, { badge: "Đã đặt" }]))}
      className={className}
    />
  );
}
