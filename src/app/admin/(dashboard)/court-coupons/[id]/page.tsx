import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtCouponForm } from "@/features/admin/components/court-coupon-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Sửa mã giảm giá" };

export default async function EditCourtCouponPage({
  params,
}: PageProps<"/admin/court-coupons/[id]">) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [coupon, courts, timeSlots] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtCoupon(token, id),
      api.courts(token, { limit: 100 }),
      api.courtTimeSlots(token),
    ]),
  );
  return (
    <>
      <AdminPageHeader
        title={coupon.code}
        description={`Đã dùng ${coupon.usedCount}${coupon.usageLimit ? `/${coupon.usageLimit}` : ""} lượt.`}
      />
      <CourtCouponForm
        coupon={coupon}
        courts={courts.items.map((court) => ({ id: court.id, name: court.name }))}
        timeSlots={timeSlots}
      />
    </>
  );
}
