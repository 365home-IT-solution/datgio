"use client";

import { Lock, LockOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Thao tác với các ô đang chọn trên lịch: đóng/mở phòng (theo ngày) hoặc khoá/mở khung giờ.
 * `card`: thẻ trong cột phải (màn hình rộng). `bar`: thanh cố định phía dưới (điện thoại, máy tính bảng).
 */
export function CalendarSelectionActions({
  variant,
  hourly,
  count,
  onBlock,
  onClear,
}: {
  variant: "card" | "bar";
  hourly: boolean;
  count: number;
  onBlock: (blocked: boolean) => void;
  onClear: () => void;
}) {
  const unit = hourly ? "khung giờ" : "ngày";
  const actions = (
    <>
      <Button type="button" className="h-11 rounded-xl" onClick={() => onBlock(true)}>
        <Lock />
        {hourly ? "Khoá" : "Đóng phòng"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-11 rounded-xl"
        onClick={() => onBlock(false)}
      >
        <LockOpen />
        {hourly ? "Mở khoá" : "Mở phòng"}
      </Button>
    </>
  );

  if (variant === "bar") {
    return (
      <div
        role="region"
        aria-label="Thao tác với ô đã chọn"
        data-floating-bar
        className="fixed inset-x-0 bottom-16 z-40 flex flex-col gap-2 border-t bg-background px-4 py-3 shadow-[0_-4px_16px_color-mix(in_oklab,var(--foreground)_8%,transparent)] md:bottom-0 xl:hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium" aria-live="polite">
            Đã chọn {count} {unit}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            <X />
            Bỏ chọn
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">{actions}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border p-5">
      <h2 className="text-lg font-semibold">
        Đã chọn {count} {unit}
      </h2>
      <p className="text-sm text-muted-foreground">
        {hourly
          ? "Khoá để khách không đặt được các khung giờ này; mở khoá để nhận khách trở lại."
          : "Đóng phòng để khách không đặt được các ngày này; mở phòng để nhận khách trở lại."}
      </p>
      <div className="grid grid-cols-2 gap-2">{actions}</div>
      <Button type="button" variant="ghost" onClick={onClear}>
        Bỏ chọn
      </Button>
    </div>
  );
}
