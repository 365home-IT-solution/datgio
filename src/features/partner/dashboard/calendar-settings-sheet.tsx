"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DiscountsStep } from "@/features/partner/components/discounts-step";
import { PricingStep } from "@/features/partner/components/pricing-step";
import { CheckTimesSection } from "@/features/partner/dashboard/check-times-section";

export type CalendarSetting = "pricing" | "discounts" | "times";

/**
 * Bảng "Cài đặt" của trang Lịch (điện thoại: toàn màn hình; máy tính: trượt từ phải): các tab Mức giá,
 * Ưu đãi giảm giá và (theo ngày) Giờ nhận – trả phòng. Nội dung đọc/ghi bài đăng đang chỉnh, tự lưu.
 */
export function CalendarSettingsSheet({
  hourly,
  tab,
  onTabChange,
}: {
  hourly: boolean;
  /** null = đóng */
  tab: CalendarSetting | null;
  onTabChange: (tab: CalendarSetting | null) => void;
}) {
  const tabs: { id: CalendarSetting; label: string }[] = [
    { id: "pricing", label: hourly ? "Giá các khung giờ" : "Mức giá" },
    { id: "discounts", label: "Ưu đãi giảm giá" },
    ...(hourly ? [] : [{ id: "times" as const, label: "Giờ nhận – trả phòng" }]),
  ];

  return (
    <Sheet open={tab !== null} onOpenChange={(open) => !open && onTabChange(null)}>
      <SheetContent
        side="right"
        className="gap-0 overflow-y-auto duration-300 ease-out data-[side=right]:w-full motion-reduce:animate-none data-[side=right]:sm:max-w-3xl data-[side=right]:data-open:slide-in-from-right-full data-closed:duration-200 data-closed:ease-in data-[side=right]:data-closed:slide-out-to-right-full"
      >
        <SheetHeader className="px-4 pt-6 pb-3 sm:px-8">
          <SheetTitle className="text-2xl font-semibold">Cài đặt</SheetTitle>
          <SheetDescription className="sr-only">Thay đổi được lưu tự động.</SheetDescription>
        </SheetHeader>
        <ToggleGroup
          type="single"
          spacing={2}
          value={tab ?? ""}
          onValueChange={(value) => value && onTabChange(value as CalendarSetting)}
          aria-label="Nhóm cài đặt"
          className="flex w-full shrink-0 justify-start overflow-x-auto px-4 pb-1 sm:px-8"
        >
          {tabs.map((item) => (
            <ToggleGroupItem
              key={item.id}
              value={item.id}
              className="h-10 shrink-0 rounded-full bg-muted px-4 text-sm font-medium hover:bg-muted/80 data-[state=on]:bg-foreground data-[state=on]:text-background"
            >
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="px-4 sm:px-8">
          {tab === "pricing" && <PricingStep />}
          {tab === "discounts" && <DiscountsStep />}
          {tab === "times" && <CheckTimesSection />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
