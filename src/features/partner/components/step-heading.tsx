import { cn } from "@/lib/utils";

/** Tiêu đề + mô tả đầu mỗi màn hình của trình đăng chỗ ở. */
export function StepHeading({
  title,
  description,
  className,
}: {
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
      {description && <p className="text-muted-foreground sm:text-lg">{description}</p>}
    </div>
  );
}

/** Thẻ lựa chọn lớn (dùng cho `ToggleGroupItem`): viền đậm khi được chọn. */
export const CHOICE_CARD =
  "h-auto min-h-24 w-full flex-col items-start justify-between gap-3 rounded-xl border-2 border-border bg-card p-4 text-left whitespace-normal transition-[border-color,background-color,box-shadow,transform] duration-200 ease-out hover:border-foreground/40 hover:bg-card active:scale-[0.98] data-[state=on]:border-foreground data-[state=on]:bg-muted motion-reduce:transition-none [&_svg:not([class*='size-'])]:size-7";
