import type { Metadata } from "next";
import { CalendarPage } from "@/features/partner/dashboard/calendar-page";

export const metadata: Metadata = { title: "Lịch" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

export default function Page() {
  return <CalendarPage />;
}
