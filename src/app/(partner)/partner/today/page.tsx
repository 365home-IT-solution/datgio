import type { Metadata } from "next";
import { Suspense } from "react";
import { formatDay } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { PortalBookingList } from "@/features/partner/portal/booking-list";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";

export const metadata: Metadata = { title: "Hôm nay" };

async function Today() {
  const result = await loadPortal((api, token) => api.overview(token));
  if (result.locked) return <PortalPage title="Hôm nay" locked />;
  const data = result.data;
  const stats = [
    { label: "Đơn hôm nay", value: String(data.today.length) },
    { label: "Đơn chờ thanh toán", value: String(data.pendingBookings) },
    { label: "Đơn trong tháng", value: String(data.monthBookings) },
    { label: "Đã thu trong tháng", value: formatMoney(data.monthRevenue) },
  ];
  return (
    <PortalPage title="Hôm nay" description={`${formatDay(data.date)} · ${data.courtCount} sân`}>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="rounded-2xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{item.value}</dd>
          </div>
        ))}
      </dl>
      <PortalBookingList bookings={data.today} empty="Hôm nay chưa có khách đặt." />
    </PortalPage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Today />
    </Suspense>
  );
}
