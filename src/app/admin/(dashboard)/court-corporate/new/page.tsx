import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CorporateForm } from "@/features/corporate/components/corporate-form";

export const metadata: Metadata = { title: "Thêm công ty" };

export default function NewCorporatePage() {
  return (
    <>
      <AdminPageHeader
        title="Thêm công ty"
        description="Khai báo công ty và hạn mức giờ sân mỗi kỳ. Sau đó thêm nhân viên để họ đặt sân bằng hạn mức này."
      />
      <CorporateForm account={null} />
    </>
  );
}
