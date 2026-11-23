"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HolidayCard } from "@/features/partner/components/holiday-card";
import { MoneyInput } from "@/features/partner/components/money-input";
import { useListing } from "@/features/partner/listing-store";
import {
  MAX_HOLIDAYS,
  toDateValue,
  WEEKDAYS,
  type CustomHoliday,
  type ListingDraft,
} from "@/features/partner/listing-draft";

/** Bỏ khoá khi để trống, để "không có giá riêng" không lưu thành 0. */
function setPrice<K extends string>(
  prices: Partial<Record<K, number>>,
  key: K,
  value: number | null,
) {
  const next = { ...prices };
  if (value) next[key] = value;
  else delete next[key];
  return next;
}

/** Giá theo ngày: giá cơ sở, giá riêng theo thứ (để trống = dùng giá cơ sở) và ngày lễ tự tạo. */
export function DailyPricing() {
  const daily = useListing((state) => state.daily);
  const discounts = useListing((state) => state.discounts);
  const update = useListing((state) => state.update);
  const today = toDateValue(new Date());

  const setHolidays = (holidays: CustomHoliday[]) => update({ daily: { ...daily, holidays } });
  const addHoliday = () =>
    setHolidays([
      ...daily.holidays,
      { id: crypto.randomUUID(), name: "", from: "", to: "", price: null },
    ]);
  const changeHoliday = (id: string, patch: Partial<CustomHoliday>) =>
    setHolidays(daily.holidays.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  // Xoá ngày lễ thì bỏ luôn ngày đó khỏi phạm vi áp dụng của các ưu đãi
  const removeHoliday = (id: string) => {
    const nextDiscounts: ListingDraft["discounts"] = {};
    for (const [key, discount] of Object.entries(discounts)) {
      if (discount) {
        nextDiscounts[key as keyof typeof nextDiscounts] = {
          ...discount,
          holidays: discount.holidays.filter((holidayId) => holidayId !== id),
        };
      }
    }
    update({
      daily: { ...daily, holidays: daily.holidays.filter((item) => item.id !== id) },
      discounts: nextDiscounts,
    });
  };
  // Ô giá đã có ký hiệu ₫ riêng nên gợi ý chỉ ghi số
  const fallback = daily.base ? new Intl.NumberFormat("vi-VN").format(daily.base) : "Giá cơ sở";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Giá cơ sở mỗi đêm</h2>
        <MoneyInput
          label="Giá cơ sở mỗi đêm"
          value={daily.base}
          placeholder="vd 500.000"
          onChange={(base) => update({ daily: { ...daily, base } })}
          inputClassName="h-16 rounded-xl pr-10 text-3xl font-semibold md:text-3xl"
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Giờ nhận và trả phòng</h2>
          <p className="text-sm text-muted-foreground">
            Khách nhận phòng từ giờ nhận phòng và trả phòng trước giờ trả phòng.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Giờ nhận phòng</span>
            <Input
              type="time"
              value={daily.checkIn}
              aria-invalid={daily.checkIn === "" || undefined}
              onChange={(event) => update({ daily: { ...daily, checkIn: event.target.value } })}
              className="h-11 text-base md:text-base"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Giờ trả phòng</span>
            <Input
              type="time"
              value={daily.checkOut}
              aria-invalid={daily.checkOut === "" || undefined}
              onChange={(event) => update({ daily: { ...daily, checkOut: event.target.value } })}
              className="h-11 text-base md:text-base"
            />
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-1">
        <h2 className="text-lg font-medium">Thiết lập giá theo thứ</h2>
        <p className="mb-2 text-sm text-muted-foreground">
          Để trống những ngày dùng giá cơ sở. Thường đặt giá cao hơn cho Thứ Sáu và Thứ Bảy.
        </p>
        {WEEKDAYS.map((day) => (
          <div key={day.id} className="flex items-center justify-between gap-4 border-b py-2">
            <span>{day.label}</span>
            <MoneyInput
              label={`Giá ${day.label}`}
              value={daily.weekdays[day.id]}
              placeholder={fallback}
              onChange={(value) =>
                update({ daily: { ...daily, weekdays: setPrice(daily.weekdays, day.id, value) } })
              }
              className="w-44 shrink-0"
            />
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Thiết lập giá ngày lễ</h2>
          <p className="text-sm text-muted-foreground">
            Tự tạo ngày lễ: đặt tên, chọn thời hạn và nhập giá. Giá ngày lễ được ưu tiên hơn giá
            theo thứ.
          </p>
        </div>
        {daily.holidays.map((holiday, index) => (
          <HolidayCard
            key={holiday.id}
            holiday={holiday}
            index={index}
            today={today}
            onChange={(patch) => changeHoliday(holiday.id, patch)}
            onRemove={() => removeHoliday(holiday.id)}
          />
        ))}
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start rounded-full px-5"
          disabled={daily.holidays.length >= MAX_HOLIDAYS}
          onClick={addHoliday}
        >
          <Plus />
          Thêm ngày lễ
        </Button>
      </section>
    </div>
  );
}
