"use client";

import { PropertyTypeCards } from "@/features/partner/components/property-type-cards";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";

/** Điều nào mô tả chính xác nhất chỗ ở: Homestay, Khách sạn, Minihouse, Villa (thẻ có ảnh minh hoạ). */
export function PropertyTypeStep() {
  const value = useListing((state) => state.propertyType);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading title="Điều nào sau đây mô tả chính xác nhất về chỗ ở của bạn?" />
      <PropertyTypeCards value={value} onChange={(propertyType) => update({ propertyType })} />
    </div>
  );
}
