import { cn } from "@/lib/utils";

/** Điểm SEO 0–100: xanh ≥ 80, cam ≥ 50, đỏ < 50. */
export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 min-w-11 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums",
        score >= 80
          ? "bg-primary/15 text-primary"
          : score >= 50
            ? "bg-warning/20 text-amber-700 dark:text-warning"
            : "bg-destructive/15 text-destructive",
        className,
      )}
    >
      {score}
    </span>
  );
}
