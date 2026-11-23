import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PartnerShell } from "@/features/partner/dashboard/partner-shell";

/** Khu quản lý của đối tác: dữ liệu riêng, không index. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Nội dung khu này nằm trong trình duyệt của đối tác (IndexedDB) và chỉ hiện sau khi nạp xong và
 * đã đăng nhập, nên không có giao diện dựng sẵn để chuyển trang tức thì: bỏ kiểm tra instant navigation
 * (khai báo ở cả layout và từng trang).
 */
export const instant = false;

export default function PartnerDashboardLayout({ children }: LayoutProps<"/partner">) {
  return (
    <>
      {/* Dựng theo request: `PartnerShell` chỉ render trang sau khi nạp dữ liệu trình duyệt, nên dấu
          hiệu "cố ý động" phải đặt ở đây (vd `/partner/listings/[id]` có id chỉ biết lúc chạy). */}
      <Suspense>
        <RequestTimeMarker />
      </Suspense>
      <PartnerShell>{children}</PartnerShell>
    </>
  );
}

async function RequestTimeMarker() {
  await connection();
  return null;
}
