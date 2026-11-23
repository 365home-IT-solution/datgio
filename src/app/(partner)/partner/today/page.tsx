import type { Metadata } from "next";
import { TodayPage } from "@/features/partner/dashboard/today-page";

export const metadata: Metadata = { title: "Hôm nay" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

export default function Page() {
  return <TodayPage />;
}
