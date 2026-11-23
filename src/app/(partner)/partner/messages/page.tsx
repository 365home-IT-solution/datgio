import type { Metadata } from "next";
import { MessagesPage } from "@/features/partner/dashboard/messages-page";

export const metadata: Metadata = { title: "Tin nhắn" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

export default function Page() {
  return <MessagesPage />;
}
