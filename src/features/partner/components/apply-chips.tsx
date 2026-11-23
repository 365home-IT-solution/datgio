"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const NONE = "__none";

const CHIP =
  "h-10 rounded-full border-2 border-border bg-card px-4 text-sm hover:border-foreground/40 hover:bg-card data-[state=on]:border-foreground data-[state=on]:bg-muted";

/**
 * Nhóm chip chọn nhiều cho phạm vi áp dụng ưu đãi, có thêm chip "Không áp dụng"
 * (bật khi không chọn mục nào; bấm vào thì bỏ chọn tất cả).
 */
export function ApplyChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; label: string; title?: string }[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <ToggleGroup
      type="multiple"
      spacing={2}
      aria-label={label}
      value={value.length > 0 ? value : [NONE]}
      onValueChange={(next) => {
        const pickedNone = next.includes(NONE) && value.length > 0;
        onChange(pickedNone ? [] : next.filter((id) => id !== NONE));
      }}
      className="flex w-full flex-wrap justify-start"
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.id}
          value={option.id}
          title={option.title}
          aria-label={option.title}
          className={CHIP}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
      <ToggleGroupItem value={NONE} className={CHIP}>
        Không áp dụng
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
