"use client";

import { BusinessInfoForm } from "@/features/partner/dashboard/business-info-form";
import { IdentityForm } from "@/features/partner/dashboard/identity-form";
import { usePartnerStore } from "@/features/partner/partner-store";

/**
 * Toàn bộ thông tin doanh nghiệp, chia ba phần: loại hình và đăng ký kinh doanh, người đại diện (CCCD),
 * tài khoản nhận tiền. Dùng ở trang Tài khoản và tab "Hợp đồng & giấy tờ" của bài đăng.
 */
export function BusinessProfileSections() {
  const registered = usePartnerStore(
    (state) =>
      state.profile.businessType === "household" || state.profile.businessType === "company",
  );
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Loại hình kinh doanh</h2>
          <p className="text-sm text-muted-foreground">
            Hộ kinh doanh và doanh nghiệp cần thêm tên, mã số thuế và địa chỉ đăng ký.
          </p>
        </div>
        <BusinessInfoForm part="business" />
      </section>
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">
            {registered ? "Người đại diện ký hợp đồng" : "Thông tin của bạn"}
          </h2>
          <p className="text-sm text-muted-foreground">Theo căn cước công dân (CCCD).</p>
        </div>
        <IdentityForm />
      </section>
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Tài khoản nhận tiền</h2>
          <p className="text-sm text-muted-foreground">
            datgio.vn chuyển tiền đặt phòng vào tài khoản này theo hợp đồng.
          </p>
        </div>
        <BusinessInfoForm part="bank" />
      </section>
      <p className="text-sm text-muted-foreground">
        Thông tin chỉ dùng để xác minh, làm hợp đồng và chi trả. Hiện được lưu trên thiết bị này cho
        tới khi datgio.vn kết nối hệ thống hợp đồng.
      </p>
    </div>
  );
}
