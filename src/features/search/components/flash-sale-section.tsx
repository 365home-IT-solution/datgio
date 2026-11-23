"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ListingRow } from "@/features/search/components/listing-row";
import type { Listing } from "@/features/search/listing";

const pad = (value: number) => String(value).padStart(2, "0");

/** Số giây còn lại tới hết ngày (giờ máy người xem); null khi chưa chạy trên trình duyệt. */
function useSecondsToMidnight(): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setSeconds(Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  return seconds;
}

function Countdown() {
  const seconds = useSecondsToMidnight();
  const parts =
    seconds === null
      ? ["--", "--", "--"]
      : [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map(pad);

  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      Kết thúc sau
      {/* Đọc màn hình: không đọc từng giây */}
      <span aria-hidden className="flex items-center gap-1 font-semibold tabular-nums">
        {parts.map((part, index) => (
          <span key={index} className="flex items-center gap-1">
            {index > 0 && <span className="text-foreground">:</span>}
            <span className="rounded-full bg-foreground px-2 py-0.5 text-background">{part}</span>
          </span>
        ))}
      </span>
      <span className="sr-only">cuối ngày hôm nay</span>
    </p>
  );
}

/** Flash sale: chỗ ở đang giảm giá, giảm nhiều nhất trước, kèm đồng hồ đếm ngược tới hết ngày. */
export function FlashSaleSection({
  listings,
  isSample,
  className,
}: {
  listings: Listing[];
  isSample: boolean;
  className?: string;
}) {
  const deals = listings
    .filter((listing) => listing.discountPercent > 0)
    .sort((a, b) => b.discountPercent - a.discountPercent);

  return (
    <ListingRow
      title={
        <Image
          src="/icons/flash-sale.png"
          alt="Flash Sale"
          width={56}
          height={56}
          // Ảnh nền trắng: hoà vào nền trang sáng
          className="size-14 animate-wiggle mix-blend-multiply motion-reduce:animate-none dark:mix-blend-normal"
        />
      }
      aside={<Countdown />}
      note={isSample ? "Dữ liệu mẫu (chỉ khi chạy dev): tên và giá là hư cấu." : undefined}
      listings={deals}
      tiles={Object.fromEntries(
        deals.map((listing) => [listing.id, { badge: `Giảm ${listing.discountPercent}%` }]),
      )}
      className={className}
    />
  );
}
