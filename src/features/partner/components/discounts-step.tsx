"use client";

import { SlotDiscounts } from "@/features/partner/components/slot-discounts";
import { StayDiscounts } from "@/features/partner/components/stay-discounts";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { MAX_DISCOUNT_PERCENT } from "@/features/partner/listing-draft";

/** Ưu đãi giảm giá: theo khung giờ (bảng, có thời hạn) hoặc theo ngày (các ưu đãi có sẵn). */
export function DiscountsStep() {
  const hourly = useListing((state) => state.pricingMode === "hourly");
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading
        title="Thêm ưu đãi giảm giá"
        description={
          hourly
            ? "Chọn khung giờ muốn giảm giá, nhập phần trăm giảm và thời hạn áp dụng. Bỏ qua nếu bạn chưa muốn giảm giá."
            : "Bật ưu đãi, nhập phần trăm giảm, thời hạn và chọn áp dụng vào thứ nào, ngày lễ nào. Bỏ qua nếu bạn chưa muốn giảm giá."
        }
      />
      {hourly ? <SlotDiscounts /> : <StayDiscounts />}
      <p className="text-sm text-muted-foreground">
        {hourly
          ? `Hết thời hạn, khung giờ tự về giá gốc. Mức giảm tối đa ${MAX_DISCOUNT_PERCENT}%.`
          : `Ưu đãi chỉ áp dụng trong thời hạn và vào các thứ, ngày lễ đã chọn. Nhiều ưu đãi cùng khớp thì lấy mức giảm cao nhất. Tối đa ${MAX_DISCOUNT_PERCENT}%.`}
      </p>
    </div>
  );
}
