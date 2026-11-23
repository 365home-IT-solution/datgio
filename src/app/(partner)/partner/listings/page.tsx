import type { Metadata } from "next";
import { ListingsPage } from "@/features/partner/dashboard/listings-page";

export const metadata: Metadata = { title: "Bài đăng của bạn" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

export default function Page() {
  return <ListingsPage />;
}
