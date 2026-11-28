import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtCouponForm } from "@/features/admin/components/court-coupon-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Thêm mã giảm giá" };

export default async function NewCourtCouponPage() {
  const [courts, timeSlots] = await loadAdmin((api, token) =>
    Promise.all([api.courts(token, { limit: 100 }), api.courtTimeSlots(token)]),
  );
  return (
    <>
      <AdminPageHeader
        title="Thêm mã giảm giá"
        description="Khách nhập mã khi đặt sân để được giảm theo phần trăm hoặc số tiền."
      />
      <CourtCouponForm
        coupon={null}
        courts={courts.items.map((court) => ({ id: court.id, name: court.name }))}
        timeSlots={timeSlots}
      />
    </>
  );
}
