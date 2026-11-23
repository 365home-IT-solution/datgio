"use client";

import { Button } from "@/components/ui/button";
import { phaseProgress, type StepId } from "@/features/partner/listing-draft";

/** Thanh dưới cùng: tiến độ 3 phần + Quay lại / Tiếp theo. */
export function WizardFooter({
  step,
  canContinue,
  nextLabel = "Tiếp theo",
  onBack,
  onNext,
}: {
  step: StepId;
  canContinue: boolean;
  nextLabel?: string;
  onBack: () => void;
  onNext: () => void;
}) {
  const progress = phaseProgress(step);
  return (
    <footer className="fixed inset-x-0 bottom-0 z-40 bg-background">
      <div
        className="grid grid-cols-3 gap-1.5"
        role="progressbar"
        aria-label="Tiến độ đăng chỗ ở"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((progress.reduce((sum, value) => sum + value, 0) / 3) * 100)}
      >
        {progress.map((value, index) => (
          <div key={index} className="h-1.5 bg-muted">
            <div
              className="h-full bg-foreground transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${value * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mx-auto flex h-20 items-center justify-between gap-4 px-4 sm:px-6 lg:px-12">
        <Button type="button" variant="ghost" size="lg" onClick={onBack} className="underline">
          Quay lại
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={onNext}
          disabled={!canContinue}
          className="h-12 min-w-32 px-6 text-base"
        >
          {nextLabel}
        </Button>
      </div>
    </footer>
  );
}
