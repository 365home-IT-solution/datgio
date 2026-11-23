"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { SAFETY_ITEMS } from "@/features/partner/listing-draft";

/** Chia sẻ thông tin an toàn (chọn nhiều, có thể bỏ trống). */
export function SafetyStep() {
  const safety = useListing((state) => state.safety);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading title="Chia sẻ thông tin an toàn" />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-3 text-lg font-medium">
          Chỗ ở của bạn có điều nào trong số sau đây không?
        </legend>
        {SAFETY_ITEMS.map((item) => (
          <label
            key={item.id}
            htmlFor={`safety-${item.id}`}
            className="flex cursor-pointer items-center justify-between gap-4 py-3"
          >
            <span>{item.label}</span>
            <Checkbox
              id={`safety-${item.id}`}
              checked={safety.includes(item.id)}
              onCheckedChange={(checked) =>
                update({
                  safety: checked ? [...safety, item.id] : safety.filter((id) => id !== item.id),
                })
              }
              className="size-6 rounded-md [&_svg]:size-4"
            />
          </label>
        ))}
      </fieldset>
      <Separator />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Những điều quan trọng cần biết</h2>
        <p className="text-muted-foreground">
          Không được lắp camera an ninh giám sát không gian bên trong chỗ ở, kể cả khi camera không
          bật. Phải cho khách biết rõ về tất cả camera an ninh ngoài nhà.
        </p>
        <p className="text-muted-foreground">
          Hãy tuân thủ quy định pháp luật địa phương về kinh doanh lưu trú, bao gồm khai báo lưu trú
          cho khách.
        </p>
      </section>
    </div>
  );
}
