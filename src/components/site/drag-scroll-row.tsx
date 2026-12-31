"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Hàng ngang không có thanh cuộn: nắm kéo bằng chuột (điện thoại vuốt như thường) hoặc bấm nút trái, phải ở hai đầu.
 * Nút chỉ hiện khi còn nội dung bị che ở phía đó. Kéo xong không kích hoạt nhầm nút bên trong.
 */
export function DragScrollRow({
  children,
  className,
  label,
  role = "group",
  scrollTo,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  role?: "group" | "tablist";
  /** Cuộn tới vị trí `left` (px) mỗi khi `key` đổi, vd đưa giờ còn trống đầu tiên vào tầm nhìn */
  scrollTo?: { left: number; key: string } | null;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, startLeft: 0, moved: false });
  const [edge, setEdge] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdge({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [measure, children]);

  const scrollKey = scrollTo?.key;
  const scrollLeft = scrollTo?.left;
  useEffect(() => {
    const el = track.current;
    if (!el || scrollKey === undefined || scrollLeft === undefined) return;
    el.scrollLeft = scrollLeft;
    measure();
    // Chỉ cuộn khi đổi `key` (đổi sân, đổi ngày), không giật lại khi người dùng đang tự cuộn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey]);

  const shift = (direction: number) =>
    track.current?.scrollBy({
      left: direction * track.current.clientWidth * 0.7,
      behavior: "smooth",
    });

  return (
    <div className="relative">
      <div
        ref={track}
        role={role}
        aria-label={label}
        onScroll={measure}
        onPointerDown={(event) => {
          // Chuột mới tự kéo; cảm ứng đã vuốt được sẵn
          if (event.pointerType !== "mouse" || event.button !== 0 || !track.current) return;
          drag.current = {
            active: true,
            startX: event.clientX,
            startLeft: track.current.scrollLeft,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          if (!state.active || !track.current) return;
          const delta = event.clientX - state.startX;
          if (Math.abs(delta) > 4) state.moved = true;
          if (state.moved) track.current.scrollLeft = state.startLeft - delta;
        }}
        onPointerUp={() => {
          drag.current.active = false;
        }}
        onPointerLeave={() => {
          drag.current.active = false;
        }}
        // Vừa kéo xong thì nuốt cú bấm để không mở nhầm tab ở cuối đường kéo
        onClickCapture={(event) => {
          if (drag.current.moved) {
            event.stopPropagation();
            event.preventDefault();
            drag.current.moved = false;
          }
        }}
        className={cn(
          "flex [scrollbar-width:none] gap-2 overflow-x-auto select-none [&::-webkit-scrollbar]:hidden",
          className,
        )}
      >
        {children}
      </div>
      {edge.left && (
        <button
          type="button"
          aria-label="Trượt sang trái"
          onClick={() => shift(-1)}
          className="absolute top-1/2 left-0 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-background shadow-sm hover:bg-muted"
        >
          <ChevronLeft aria-hidden className="size-4" />
        </button>
      )}
      {edge.right && (
        <button
          type="button"
          aria-label="Trượt sang phải"
          onClick={() => shift(1)}
          className="absolute top-1/2 right-0 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-background shadow-sm hover:bg-muted"
        >
          <ChevronRight aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}
