import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** Danh sách lỗi dưới một ô / khung ô (bỏ qua giá trị rỗng); trình đọc màn hình đọc ngay khi hiện. */
export function FieldErrors({
  errors,
  className,
}: {
  errors: (string | undefined | null)[];
  className?: string;
}) {
  const messages = errors.filter((message): message is string => Boolean(message));
  if (messages.length === 0) return null;
  return (
    <ul role="alert" className={cn("mt-2 space-y-1 text-sm text-destructive", className)}>
      {messages.map((message) => (
        <li key={message} className="flex items-center gap-1.5">
          <Info aria-hidden className="size-3.5 shrink-0" />
          {message}
        </li>
      ))}
    </ul>
  );
}
