"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { BoardCourt } from "@/features/court/components/booking-board";

/** Khung chờ cao bằng lịch thật để trang không nhảy khi lịch tải xong */
function Placeholder() {
  return (
    <div className="min-h-[34rem] rounded-3xl border bg-card p-4 sm:p-6">
      <h2 className="text-xl font-semibold sm:text-2xl">Lịch đặt sân trực tuyến</h2>
      <p className="text-sm text-muted-foreground">Xem giờ trống và đặt lịch nhanh chóng</p>
    </div>
  );
}

const BookingBoard = dynamic(
  () => import("@/features/court/components/booking-board").then((module) => module.BookingBoard),
  { ssr: false, loading: Placeholder },
);

/**
 * Lịch đặt sân chỉ tải mã và gọi lấy giờ trống khi khách cuộn gần tới (cách 400px), để phần đầu trang chủ hiện nhanh.
 */
export function LazyBookingBoard({
  courts,
  single = false,
}: {
  courts: BoardCourt[];
  single?: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={holder}>
      {near ? <BookingBoard courts={courts} single={single} /> : <Placeholder />}
    </div>
  );
}
