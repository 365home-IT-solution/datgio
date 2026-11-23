import { cn } from "@/lib/utils";

/**
 * Ngôi sao 5 cánh đỉnh nhọn (đa giác, không viền). Icon `Star` của lucide có góc bo tròn trong
 * chính đường vẽ nên không dùng được cho hạng sao.
 */
export function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("fill-current", className)}>
      <polygon points="12,1.5 14.94,8.45 22.46,9.1 16.75,14.05 18.47,21.4 12,17.5 5.53,21.4 7.25,14.05 1.54,9.1 9.06,8.45" />
    </svg>
  );
}
