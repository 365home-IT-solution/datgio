"use client";

import { CounterRow } from "@/features/partner/components/counter-row";
import { StepHeading } from "@/features/partner/components/step-heading";
import { useListing } from "@/features/partner/listing-store";
import { BASIC_COUNTERS } from "@/features/partner/listing-draft";

/** Những điều cơ bản: số khách, phòng ngủ, giường, phòng tắm. */
export function BasicsStep() {
  const basics = useListing((state) => state.basics);
  const update = useListing((state) => state.update);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6 sm:py-12">
      <StepHeading
        title="Hãy bắt đầu từ những điều cơ bản"
        description="Bao nhiêu người có thể ở tại đây? Bạn có thể đổi lại sau."
      />
      <div>
        {BASIC_COUNTERS.map((counter) => (
          <CounterRow
            key={counter.id}
            label={counter.label}
            value={basics[counter.id]}
            min={counter.min}
            max={counter.max}
            onChange={(value) => update({ basics: { ...basics, [counter.id]: value } })}
          />
        ))}
      </div>
    </div>
  );
}
