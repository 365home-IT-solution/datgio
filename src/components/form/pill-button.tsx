import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Nút nhỏ nền xám bo góc kiểu Airbnb, vd "Thay đổi" cạnh một mục đã chọn. */
export function PillButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        "h-8 shrink-0 rounded-lg bg-muted px-3 text-sm font-medium hover:bg-muted/70",
        className,
      )}
      {...props}
    />
  );
}
