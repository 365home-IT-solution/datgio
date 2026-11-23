"use client";

import { Building2, Gem, Leaf, Maximize2, MapPin, UsersRound, type LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import {
  HIGHLIGHTS,
  MAX_HIGHLIGHTS,
  suggestDescription,
  type HighlightId,
} from "@/features/partner/listing-draft";

const ICONS: Record<HighlightId, LucideIcon> = {
  peaceful: Leaf,
  unique: Gem,
  family: UsersRound,
  stylish: Building2,
  central: MapPin,
  spacious: Maximize2,
};

/** Chọn tối đa 2 điểm nổi bật; mô tả gợi ý cập nhật theo khi đối tác chưa tự sửa. */
export function HighlightsStep() {
  const highlights = useListing((state) => state.highlights);
  const description = useListing((state) => state.description);
  const update = useListing((state) => state.update);

  const change = (ids: HighlightId[]) => {
    const untouched = description === "" || description === suggestDescription(highlights);
    update({
      highlights: ids,
      ...(untouched && { description: suggestDescription(ids) }),
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-12">
      <StepHeading
        title="Tiếp theo, hãy mô tả chỗ ở của bạn"
        description={`Hãy chọn tối đa ${MAX_HIGHLIGHTS} điểm nổi bật. Chúng tôi sẽ dùng thông tin này để gợi ý nội dung mô tả cho bạn.`}
      />
      <ToggleGroup
        type="multiple"
        spacing={3}
        value={highlights}
        onValueChange={(ids) => change((ids as HighlightId[]).slice(0, MAX_HIGHLIGHTS))}
        aria-label="Điểm nổi bật của chỗ ở"
        className="flex w-full flex-wrap justify-start"
      >
        {HIGHLIGHTS.map((item) => {
          const Icon = ICONS[item.id];
          const full = highlights.length >= MAX_HIGHLIGHTS && !highlights.includes(item.id);
          return (
            <ToggleGroupItem
              key={item.id}
              value={item.id}
              disabled={full}
              className="h-12 gap-2.5 rounded-full border-2 border-border bg-card px-5 text-base hover:border-foreground/40 hover:bg-card data-[state=on]:border-foreground data-[state=on]:bg-muted [&_svg:not([class*='size-'])]:size-5"
            >
              <Icon aria-hidden strokeWidth={1.5} />
              {item.label}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </div>
  );
}
