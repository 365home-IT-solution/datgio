import type { Metadata } from "next";
import { AccountPage } from "@/features/partner/dashboard/account-page";

export const metadata: Metadata = { title: "Tài khoản" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

export default function Page() {
  return <AccountPage />;
}
