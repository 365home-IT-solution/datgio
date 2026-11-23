import { Badge } from "@/components/ui/badge";
import { LISTING_STATUSES, type ListingStatus } from "@/features/partner/partner-data";
import { cn } from "@/lib/utils";

const VARIANT = { pending: "secondary", listed: "default", unlisted: "outline" } as const;

/** Nhãn trạng thái bài đăng (màu nền theo trạng thái, không dùng chấm). */
export function ListingStatusBadge({
  status,
  className,
}: {
  status: ListingStatus;
  className?: string;
}) {
  const label = LISTING_STATUSES.find((item) => item.id === status)?.label ?? status;
  return (
    <Badge variant={VARIANT[status]} className={cn("h-6 px-2.5", className)}>
      {label}
    </Badge>
  );
}
