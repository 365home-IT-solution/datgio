import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Một ô của thanh tìm kiếm lớn: nhãn nhỏ + giá trị đã chọn (hoặc gợi ý). */
export function SearchField({
  label,
  value,
  placeholder,
  active = false,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "value"> & {
  label: string;
  value: string | null;
  placeholder: string;
  /** Khung chọn của ô này đang mở */
  active?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      {...props}
      className={cn(
        "h-auto min-w-0 flex-1 flex-col items-start justify-center gap-0 rounded-full border-0 px-6 text-left font-normal whitespace-normal transition-[background-color,box-shadow] duration-200 active:translate-y-0",
        active
          ? "bg-card shadow-[0_3px_12px_rgb(0_0_0/0.15)] hover:bg-card aria-expanded:bg-card dark:hover:bg-card"
          : "hover:bg-muted dark:hover:bg-muted",
        className,
      )}
    >
      <span className="text-xs font-medium">{label}</span>
      <span
        className={cn(
          "max-w-full truncate text-sm",
          value ? "font-medium" : "text-muted-foreground",
        )}
      >
        {value ?? placeholder}
      </span>
    </Button>
  );
}
