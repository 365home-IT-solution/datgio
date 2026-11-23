"use client";

import Image from "next/image";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { BookingMode } from "../search-params";
import { useSearchStore } from "../search-store";

const MODES: { id: BookingMode; label: string; icon: string }[] = [
  { id: "hour", label: "Theo giờ", icon: "/icons/mode-hour.webp" },
  { id: "overnight", label: "Qua đêm", icon: "/icons/mode-overnight.webp" },
  { id: "day", label: "Theo ngày", icon: "/icons/mode-day.webp" },
];

/**
 * Chọn hình thức đặt phòng; quyết định cách chọn thời gian và tham số trên URL tìm kiếm.
 * `stacked`: icon nằm trên chữ, gạch chân tab đang chọn (khung tìm kiếm trên điện thoại).
 */
export function BookingModeTabs({
  className,
  layout = "default",
}: {
  className?: string;
  layout?: "default" | "stacked";
}) {
  const stacked = layout === "stacked";
  const active = useSearchStore((state) => state.mode);
  const setMode = useSearchStore((state) => state.setMode);

  return (
    <ToggleGroup
      type="single"
      value={active}
      // Bấm lại tab đang chọn trả về chuỗi rỗng: bỏ qua để luôn có một hình thức được chọn
      onValueChange={(value) => value && setMode(value as BookingMode)}
      aria-label="Hình thức đặt phòng"
      className={cn(
        "gap-1.5 rounded-none sm:gap-2 lg:gap-3",
        // Màn hình nhỏ: hàng nút cuộn ngang khi không đủ chỗ; shrink-0 để không bị co dọc (cắt
        // mất nút) khi nằm trong cột flex, vd khung tìm kiếm trên điện thoại
        "max-w-full shrink-0 [scrollbar-width:none] justify-start overflow-x-auto py-1 lg:max-w-none lg:justify-center lg:overflow-visible lg:py-0",
        stacked && "justify-center gap-4",
        className,
      )}
    >
      {MODES.map(({ id, label, icon }) => {
        const selected = id === active;
        return (
          <ToggleGroupItem
            key={id}
            value={id}
            className={cn(
              "group/tab relative min-w-0 font-normal transition-colors duration-200",
              stacked
                ? cn(
                    "h-auto flex-col gap-1 rounded-none border-0 bg-transparent px-2 pt-1 pb-2.5 text-xs shadow-none hover:bg-transparent data-[state=on]:bg-transparent",
                    selected ? "font-semibold text-foreground" : "text-muted-foreground",
                  )
                : cn(
                    // Màn hình nhỏ: nút viên thuốc; đang chọn nền xám, còn lại nền trắng có bóng nhẹ
                    // Điện thoại hẹp: thu gọn để cả ba nút vừa một hàng và nằm giữa header
                    "h-10 gap-1 rounded-full border px-2.5 text-[13px] shadow-sm sm:gap-1.5 sm:px-3.5 sm:text-sm",
                    selected
                      ? "border-foreground/10 bg-muted font-medium text-foreground shadow-none data-[state=on]:bg-muted"
                      : "bg-card text-foreground hover:bg-muted",
                    // Màn hình lớn: tab gạch chân như cũ
                    "lg:h-12 lg:gap-2 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-3 lg:shadow-none lg:hover:bg-transparent lg:data-[state=on]:bg-transparent",
                    !selected && "lg:text-muted-foreground lg:hover:text-foreground",
                  ),
            )}
          >
            <Image
              src={icon}
              alt=""
              width={128}
              height={128}
              className={cn(
                "transition-[transform,opacity] duration-300 ease-spring group-hover/tab:scale-110 group-active/tab:scale-95 motion-reduce:transition-none",
                stacked ? "size-8" : "size-5 sm:size-6 lg:size-7",
                !selected &&
                  (stacked ? "opacity-70" : "lg:opacity-60 lg:group-hover/tab:opacity-100"),
              )}
            />
            {label}
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-3 bottom-0 h-0.5 origin-center rounded-full bg-primary transition-transform duration-300 ease-spring motion-reduce:transition-none",
                stacked ? "block bg-foreground" : "hidden lg:block",
                selected ? "scale-x-100" : "scale-x-0",
              )}
            />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
