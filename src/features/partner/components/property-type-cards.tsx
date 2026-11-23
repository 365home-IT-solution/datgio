"use client";

import Image from "next/image";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PROPERTY_TYPES, type PropertyType } from "@/features/partner/listing-draft";
import { cn } from "@/lib/utils";

/**
 * Thẻ chọn loại hình lưu trú có ảnh minh hoạ (Homestay, Khách sạn, Minihouse, Villa). Màn hình rộng: thẻ cao xếp theo
 * cột, ảnh ở giữa, mô tả chỉ hiện ở thẻ đang chọn. Điện thoại: thẻ ngang, tên bên trái, ảnh bên phải.
 */
export function PropertyTypeCards({
  value,
  onChange,
  types = PROPERTY_TYPES,
  className,
}: {
  value: PropertyType | null;
  onChange: (value: PropertyType) => void;
  /** Các loại cho chọn; mặc định đủ bốn loại */
  types?: readonly (typeof PROPERTY_TYPES)[number][];
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      spacing={4}
      value={value ?? ""}
      onValueChange={(id) => id && onChange(id as PropertyType)}
      aria-label="Loại hình lưu trú"
      className={cn(
        "grid w-full grid-cols-1 items-stretch sm:grid-cols-2",
        types.length > 2 && "lg:grid-cols-4",
        className,
      )}
    >
      {types.map((type) => {
        const selected = value === type.id;
        return (
          <ToggleGroupItem
            key={type.id}
            value={type.id}
            aria-label={`${type.label}: ${type.description}`}
            className={cn(
              "group h-auto w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-left whitespace-normal",
              "transition-[border-color,box-shadow,transform,background-color] duration-200 ease-out hover:bg-card hover:shadow-md active:scale-[0.98] motion-reduce:transition-none",
              "data-[state=on]:border-foreground data-[state=on]:bg-card data-[state=on]:shadow-[inset_0_0_0_1px_var(--foreground)]",
              "sm:min-h-[22rem] sm:flex-col sm:justify-center sm:gap-6 sm:p-6 sm:text-center",
            )}
          >
            <span className="flex flex-col gap-1 sm:order-2 sm:items-center">
              <span className="text-lg font-semibold">{type.label}</span>
              <span
                className={cn(
                  "text-sm font-normal text-muted-foreground transition-[opacity,max-height] duration-300 ease-out motion-reduce:transition-none",
                  "sm:max-w-56 sm:overflow-hidden",
                  selected ? "sm:max-h-16 sm:opacity-100" : "sm:max-h-0 sm:opacity-0",
                )}
              >
                {type.description}
              </span>
            </span>
            <Image
              src={type.image}
              alt=""
              width={1024}
              height={1024}
              sizes="(min-width: 640px) 176px, 96px"
              className={cn(
                "size-24 shrink-0 object-contain transition-transform duration-300 ease-out motion-reduce:transition-none sm:order-1 sm:size-44",
                "group-hover:scale-[1.04]",
                selected && "scale-[1.04]",
              )}
            />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
