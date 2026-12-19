"use client";

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export const COURT_BOOKING_ANCHOR = "court-booking";

/**
 * Thanh cố định cuối màn hình điện thoại: giá từ, nút gọi và nút "Đặt sân" cuộn tới lưới giờ.
 * Tự ẩn khi lưới giờ đã nằm trong màn hình để không che nội dung.
 */
export function CourtStickyBar({
  priceFrom,
  phone,
}: {
  priceFrom: string | null;
  phone: string | null;
}) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const target = document.getElementById(COURT_BOOKING_ANCHOR);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), {
      rootMargin: "0px 0px -35% 0px",
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3">
        {priceFrom && (
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Giá từ
            <span className="block truncate text-base font-semibold text-foreground">
              {priceFrom}
            </span>
          </p>
        )}
        {phone && (
          <Button asChild variant="outline" size="icon" className="size-11 rounded-xl">
            <a href={`tel:${phone.replace(/\s+/g, "")}`} aria-label={`Gọi ${phone}`}>
              <Phone aria-hidden />
            </a>
          </Button>
        )}
        <Button asChild className="h-11 flex-1 rounded-xl">
          <a href={`#${COURT_BOOKING_ANCHOR}`}>Đặt sân</a>
        </Button>
      </div>
    </div>
  );
}
