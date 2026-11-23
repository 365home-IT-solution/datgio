"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Cuộn quá ngưỡng này (px) thì header thu gọn. */
const SCROLL_THRESHOLD = 24;

/**
 * Khung header: theo dõi vị trí cuộn và đặt `data-collapsed` / `data-expanded` để phần con (Server
 * Component) tự đổi trạng thái bằng CSS (biến thể `header-collapsed:` trong globals.css).
 *
 * Chiều cao trong luồng trang không đổi giữa hai trạng thái — phần mở rộng là lớp phủ — nên
 * nội dung bên dưới không bị nhảy khi header co giãn.
 *
 * Phần tử con có `data-search-expand` (thanh tìm kiếm thu gọn) khi bấm sẽ mở lại header đầy đủ.
 *
 * Trang thu gọn (có phần tử `data-compact-header`, biến thể `compact-page:`): header luôn thu gọn kể
 * cả ở đầu trang, ẩn trên màn hình nhỏ và bỏ khoảng đệm bù phần mở rộng — tất cả bằng CSS, không
 * đọc đường dẫn (`usePathname()` trong layout làm Next.js không dựng sẵn được trang có tham số động).
 */
export function HeaderShell({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame = 0;
      setScrolled(window.scrollY > SCROLL_THRESHOLD);
    };
    const onScroll = () => {
      setExpanded(false);
      if (!frame) frame = requestAnimationFrame(sync);
    };
    // Trang có thể được mở lại ở vị trí đã cuộn (khôi phục cuộn, liên kết neo)
    frame = requestAnimationFrame(sync);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  return (
    <>
      <header
        data-collapsed={scrolled && !expanded}
        data-expanded={expanded}
        // Trang thu gọn trên màn hình nhỏ: trang tự có thanh trên cùng riêng (vd trang kết quả)
        className={cn("group/header sticky top-0 z-50 max-lg:compact-page:hidden", className)}
        onClick={(event) => {
          if ((event.target as Element).closest("[data-search-expand]")) setExpanded(true);
        }}
      >
        {/* Chỉ mở rộng được khi đang thu gọn (bấm thanh thu gọn), nên có lớp nền mờ để đóng */}
        {expanded && (
          <button
            type="button"
            aria-label="Đóng tìm kiếm"
            className="fixed inset-0 -z-10 animate-in cursor-default bg-black/25 fade-in"
            onClick={() => setExpanded(false)}
          />
        )}
        {children}
      </header>
      {/* Bù phần mở rộng của header khi ở đầu trang; cuộn đi cùng nội dung */}
      <div aria-hidden className="h-14 lg:h-24 compact-page:hidden" />
    </>
  );
}
