"use client";

import { DailyPricing } from "@/features/partner/components/daily-pricing";
import { HourlyPricing } from "@/features/partner/components/hourly-pricing";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";

/** Nhập giá theo cách tính đã chọn ở bước trước. */
export function PricingStep() {
  const mode = useListing((state) => state.pricingMode);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      {mode === "hourly" ? (
        <>
          <StepHeading
            title="Thiết lập khung giờ và giá"
            description="Chọn khung giờ có sẵn hoặc tự tạo, tối đa 5 khung giờ. Mỗi khung giờ một giá."
          />
          <HourlyPricing />
        </>
      ) : (
        <>
          <StepHeading
            title="Bây giờ, hãy đặt giá theo ngày"
            description="Bạn có thể thay đổi giá bất cứ lúc nào."
          />
          <DailyPricing />
        </>
      )}
    </div>
  );
}
