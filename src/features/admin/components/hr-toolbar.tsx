import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { FilterPill } from "./filter-pill";
import { shiftMonth } from "@/features/admin/hr-data";

/** Thanh chọn đối tác và tháng cho các trang nhân sự; `base` là đường dẫn trang, bộ lọc nằm trên URL */
export function HrPartnerMonthBar({
  base,
  partners,
  partnerId,
  month,
}: {
  base: string;
  partners: { id: string; name: string }[];
  partnerId: string;
  month: string;
}) {
  const href = (p: string, m: string) => `${base}?partnerId=${p}&month=${m}`;
  const arrow =
    "flex size-10 items-center justify-center rounded-full border bg-background hover:bg-muted/60";
  return (
    <>
      <FilterPill
        label="Đối tác"
        options={partners.map((p) => ({
          label: p.name,
          href: href(p.id, month),
          active: p.id === partnerId,
        }))}
      />
      <Link
        prefetch={false}
        aria-label="Tháng trước"
        href={href(partnerId, shiftMonth(month, -1))}
        className={arrow}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </Link>
      <span className="min-w-24 text-center text-sm font-medium">Tháng {month}</span>
      <Link
        prefetch={false}
        aria-label="Tháng sau"
        href={href(partnerId, shiftMonth(month, 1))}
        className={arrow}
      >
        <ChevronRight aria-hidden className="size-4" />
      </Link>
    </>
  );
}
