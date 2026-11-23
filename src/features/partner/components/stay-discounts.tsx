"use client";

import { StayDiscountCard } from "@/features/partner/components/stay-discount-card";
import { useListing } from "@/features/partner/listing-store";
import {
  ALL_WEEKDAYS,
  DEFAULT_DISCOUNT_DAYS,
  DISCOUNTS,
  toDateValue,
  type DiscountId,
  type StayDiscount,
} from "@/features/partner/listing-draft";

/** Mặc định khi bật ưu đãi: mức gợi ý, 30 ngày từ hôm nay, cả tuần, không áp dụng ngày lễ. */
function defaultDiscount(percent: number): StayDiscount {
  const today = new Date();
  const end = new Date(today);
  end.setDate(end.getDate() + DEFAULT_DISCOUNT_DAYS);
  return {
    percent,
    from: toDateValue(today),
    to: toDateValue(end),
    weekdays: ALL_WEEKDAYS,
    holidays: [],
  };
}

/** Ưu đãi khi tính giá theo ngày: mỗi ưu đãi có %, thời hạn và phạm vi áp dụng. */
export function StayDiscounts() {
  const discounts = useListing((state) => state.discounts);
  const holidays = useListing((state) => state.daily.holidays);
  const update = useListing((state) => state.update);
  const goTo = useListing((state) => state.goTo);
  const today = toDateValue(new Date());

  const set = (id: DiscountId, discount: StayDiscount | null) => {
    const next = { ...discounts };
    if (discount) next[id] = discount;
    else delete next[id];
    update({ discounts: next });
  };

  return (
    <div className="flex flex-col gap-3">
      {DISCOUNTS.map((item) => (
        <StayDiscountCard
          key={item.id}
          item={item}
          discount={discounts[item.id]}
          holidays={holidays}
          today={today}
          onToggle={(on) => set(item.id, on ? defaultDiscount(item.suggested) : null)}
          onChange={(discount) => set(item.id, discount)}
          onEditHolidays={() => goTo("pricing")}
        />
      ))}
    </div>
  );
}
