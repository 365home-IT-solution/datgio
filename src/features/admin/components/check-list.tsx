import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import type { Check } from "@/features/seo/seo-audit";
import { cn } from "@/lib/utils";

const ICON = {
  ok: { Icon: CircleCheck, className: "text-primary", label: "Đạt" },
  warn: { Icon: CircleAlert, className: "text-warning", label: "Nên sửa" },
  error: { Icon: CircleX, className: "text-destructive", label: "Cần sửa" },
} as const;

/** Danh sách tiêu chí kiểm tra (lỗi trước, đạt sau). */
export function CheckList({ checks, className }: { checks: Check[]; className?: string }) {
  const order = { error: 0, warn: 1, ok: 2 } as const;
  const sorted = [...checks].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <ul className={cn("grid gap-x-6 gap-y-2 py-1 text-sm md:grid-cols-2", className)}>
      {sorted.map((check) => {
        const { Icon, className: tone, label } = ICON[check.status];
        return (
          <li key={check.label} className="flex gap-2">
            <Icon aria-label={label} className={cn("mt-0.5 size-4 shrink-0", tone)} />
            <span className="min-w-0">
              <span className="font-medium">{check.label}</span>
              {check.detail && (
                <span className="block break-words text-muted-foreground">{check.detail}</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
