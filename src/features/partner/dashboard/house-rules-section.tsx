"use client";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CountedTextarea } from "@/features/partner/components/counted-textarea";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import { HOUSE_RULE_TOGGLES, type ArrivalGuide } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Nội quy: thú cưng, sự kiện, hút thuốc, giờ yên tĩnh và nội quy khác. */
export function HouseRulesSection({
  listingId,
  guide,
}: {
  listingId: string;
  guide: ArrivalGuide;
}) {
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  const setRules = (patch: Partial<ArrivalGuide["rules"]>) =>
    updateGuide(listingId, { rules: { ...guide.rules, ...patch } });

  return (
    <EditorSection title="Nội quy" description="Khách phải đồng ý với nội quy trước khi đặt phòng.">
      <div className="flex flex-col divide-y">
        {HOUSE_RULE_TOGGLES.map((rule) => (
          <label
            key={rule.id}
            htmlFor={`rule-${rule.id}`}
            className="flex cursor-pointer items-center justify-between gap-4 py-4"
          >
            <span>{rule.label}</span>
            <Switch
              id={`rule-${rule.id}`}
              checked={guide.rules[rule.id]}
              onCheckedChange={(checked) => setRules({ [rule.id]: checked })}
            />
          </label>
        ))}
      </div>
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-3 font-medium">Giờ yên tĩnh</legend>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Từ</span>
            <Input
              type="time"
              value={guide.rules.quietFrom}
              onChange={(event) => setRules({ quietFrom: event.target.value })}
              className="h-11 text-base md:text-base"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Đến</span>
            <Input
              type="time"
              value={guide.rules.quietTo}
              onChange={(event) => setRules({ quietTo: event.target.value })}
              className="h-11 text-base md:text-base"
            />
          </label>
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <h2 className="font-medium">Nội quy khác</h2>
        <CountedTextarea
          label="Nội quy khác"
          value={guide.rules.extra}
          max={1000}
          onChange={(extra) => setRules({ extra })}
          className="min-h-36 text-base md:text-base"
        />
      </div>
    </EditorSection>
  );
}
